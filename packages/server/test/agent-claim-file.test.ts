import { chmod, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { claimsFolder, takeClaimFile, writeClaimFile } from '../src/agents/claim-file.js';

const CODE = 'abcdefghijklmnop1234';
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'backseat-browser-claim-file-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('claim files', () => {
  // POSIX permission bits, owners and named pipes do not exist on Windows (Node reports every file as mode 0o666).
  const posix = it.skipIf(process.platform === 'win32');
  const windowsOnly = it.skipIf(process.platform !== 'win32');
  const take = async (path: string): Promise<Awaited<ReturnType<typeof takeClaimFile>>> =>
    await takeClaimFile(path, { claimsFolder: claimsFolder(root) });

  posix('writes the code readable only by the owner, inside a private folder', async () => {
    const file = await writeClaimFile(root, CODE);
    expect((await stat(file.path)).mode & 0o777).toBe(0o600);
    expect((await stat(dirname(file.path))).mode & 0o777).toBe(0o700);
  });

  it('gives the code once and deletes the file', async () => {
    const file = await writeClaimFile(root, CODE);
    expect(await take(file.path)).toEqual({ code: CODE });
    expect(await readdir(dirname(file.path))).toEqual([]);
    expect(await take(file.path)).toEqual({ problem: 'missing' });
  });

  it('removes its folder', async () => {
    const file = await writeClaimFile(root, CODE);
    await file.remove();
    await expect(stat(dirname(file.path))).rejects.toThrow();
  });

  posix('refuses a file other users can read', async () => {
    const path = join(root, 'claim');
    await writeFile(path, CODE, { mode: 0o600 });
    await chmod(path, 0o644);
    expect(await takeClaimFile(path)).toEqual({ problem: 'not-private' });
  });

  posix('refuses a symbolic link', async () => {
    const target = join(root, 'target');
    await writeFile(target, CODE, { mode: 0o600 });
    const path = join(root, 'claim');
    await symlink(target, path);
    expect(await takeClaimFile(path)).toEqual({ problem: 'not-a-file' });
  });

  it('refuses content that is not a claim code', async () => {
    const file = await writeClaimFile(root, CODE);
    await writeFile(file.path, 'not a code');
    expect(await take(file.path)).toEqual({ problem: 'invalid' });
  });

  posix('refuses a file another user owns', async () => {
    const path = join(root, 'claim');
    await writeFile(path, CODE, { mode: 0o600 });
    const uid = vi.spyOn(process, 'getuid').mockReturnValue((process.getuid?.() ?? 0) + 1);
    try {
      expect(await takeClaimFile(path)).toEqual({ problem: 'wrong-owner' });
    } finally {
      uid.mockRestore();
    }
  });

  it('refuses a folder in place of the file', async () => {
    const path = join(root, 'claim');
    await mkdir(path, { mode: 0o700 });
    expect(await takeClaimFile(path)).toEqual({ problem: 'not-a-file' });
  });

  posix('refuses a named pipe without waiting for a writer', async () => {
    const path = join(root, 'claim');
    execFileSync('mkfifo', ['-m', '600', path]);
    expect(await takeClaimFile(path)).toEqual({ problem: 'not-a-file' });
  }, 3_000);

  describe('on Windows', () => {
    // These run on every system with the Windows rules, so the branch is checked where CI has no Windows too.
    const takeAsWindows = async (path: string): Promise<Awaited<ReturnType<typeof takeClaimFile>>> =>
      await takeClaimFile(path, { claimsFolder: claimsFolder(root), platform: 'win32' });

    it('takes a file in a run folder although its mode says anyone can read it', async () => {
      const file = await writeClaimFile(root, CODE);
      await chmod(file.path, 0o666);
      expect(await takeAsWindows(file.path)).toEqual({ code: CODE });
      expect(await readdir(dirname(file.path))).toEqual([]);
    });

    it('refuses a file outside the claims folder', async () => {
      const path = join(root, 'claim');
      await writeFile(path, CODE, { mode: 0o600 });
      expect(await takeAsWindows(path)).toEqual({ problem: 'not-private' });
    });

    it('refuses a file whose run folder is a link to a folder elsewhere', async () => {
      const elsewhere = join(root, 'elsewhere');
      await mkdir(elsewhere);
      await writeFile(join(elsewhere, 'claim'), CODE, { mode: 0o600 });
      await mkdir(claimsFolder(root), { recursive: true });
      const run = join(claimsFolder(root), 'run-linked');
      await symlink(elsewhere, run, 'junction');
      expect(await takeAsWindows(join(run, 'claim'))).toEqual({ problem: 'not-private' });
    });

    it('refuses a link to a claim file', async (context) => {
      const file = await writeClaimFile(root, CODE);
      const link = join(dirname(file.path), 'link');
      try {
        await symlink(file.path, link, 'file');
      } catch (error) {
        // Windows lets only an administrator or developer mode make a file link.
        if ((error as NodeJS.ErrnoException).code === 'EPERM') context.skip();
        throw error;
      }
      expect(await takeClaimFile(link, { claimsFolder: dirname(dirname(file.path)), platform: 'win32' })).toEqual({ problem: 'not-a-file' });
    });

    it('gives each run folder an access list of the current user alone before writing the code', async () => {
      const calls: string[][] = [];
      let acl = '';
      let filesWhenRestricted: string[] = [];
      const file = await writeClaimFile(root, CODE, {
        platform: 'win32',
        run: async (command, args) => {
          calls.push([command, ...args]);
          if (command === 'icacls') {
            const aclFile = args[2] as string;
            acl = (await readFile(aclFile)).toString('utf16le');
            filesWhenRestricted = await readdir(aclFile.replace(/\.acl$/, ''));
          }
          return command === 'whoami' ? '"host\\ada","S-1-5-21-1-2-3-1001"\r\n' : '';
        },
      });
      const folder = dirname(file.path);
      expect(calls).toEqual([
        ['whoami', '/user', '/fo', 'csv', '/nh'],
        ['icacls', claimsFolder(root), '/restore', `${folder}.acl`],
      ]);
      expect(acl).toBe(`${basename(folder)}\r\nD:P(A;OICI;FA;;;S-1-5-21-1-2-3-1001)\r\n`);
      expect(filesWhenRestricted).toEqual([]);
      expect(await readdir(claimsFolder(root))).toEqual([basename(folder)]);
    });

    it('writes no code and leaves no folder when the folder cannot be made private', async () => {
      await expect(
        writeClaimFile(root, CODE, {
          platform: 'win32',
          run: async (command) => {
            if (command === 'icacls') throw new Error('Access is denied.');
            return '"host\\ada","S-1-5-21-1-2-3-1001"';
          },
        }),
      ).rejects.toThrow('could not make the folder for this turn');
      expect(await readdir(claimsFolder(root))).toEqual([]);
    });

    windowsOnly('gives the run folder one entry, the current user with full control', async () => {
      const file = await writeClaimFile(root, CODE);
      const folder = dirname(file.path);
      const listed = execFileSync('icacls', [folder], { encoding: 'utf8' });
      const entries = listed.split(/\r?\n\s*\r?\n/)[0]!.replace(folder, '').split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '');
      const user = execFileSync('whoami', { encoding: 'utf8' }).trim().toLowerCase();
      expect(entries.map((entry) => entry.toLowerCase())).toEqual([`${user}:(oi)(ci)(f)`]);
    });
  });
});
