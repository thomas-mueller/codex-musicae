// @vitest-environment node
import {
  asRoot,
  asSystem,
  fileUri,
  listAppFolderCommand,
  placeInAppCommand,
  readFromAppCommand,
  shellQuote,
  stagedPath,
  viewPdfCommand,
} from '../../scripts/lib/android-intent.mjs';

const PKG = 'app.web.example';

describe('commands of the native suite', () => {
  it('TST-019 a file of the app is addressed in its own FileProvider by the folder name of file_paths.xml and its encoded file name', () => {
    expect(fileUri({ pkg: PKG, fileName: 'a.pdf' })).toBe(`content://${PKG}.fileprovider/send/a.pdf`);
    expect(fileUri({ pkg: PKG, fileName: 'a b(2).pdf' })).toContain(`/${encodeURIComponent('a b(2).pdf')}`);
  });

  it('TST-019 a pushed file is moved into the folder of the app as the app, and the staged copy is removed', () => {
    const command = placeInAppCommand({ pkg: PKG, fileName: 'a b.pdf' });
    expect(command).toContain(`run-as ${PKG} sh -c`);
    expect(command).toContain(shellQuote(stagedPath('a b.pdf')));
    expect(command).toContain(`rm -f ${shellQuote(stagedPath('a b.pdf'))}`);
  });

  it('TST-019 the file of the app is read back as the app and as base64', () => {
    expect(readFromAppCommand({ pkg: PKG, fileName: 'a.pdf' })).toMatch(new RegExp(`^run-as ${PKG} base64 `));
    expect(listAppFolderCommand({ pkg: PKG })).toContain(`run-as ${PKG} ls`);
  });

  it('TST-019 a file name with a space or a bracket is quoted', () => {
    expect(shellQuote('a b(2).pdf')).toBe("'a b(2).pdf'");
  });

  it('TST-019 a single quote cannot end the quoting', () => {
    expect(shellQuote("it's")).toBe("'it'\\''s'");
  });

  it('TST-019 the open command is a VIEW intent for the main activity, with the grants that let the app open the file as writable', () => {
    const command = viewPdfCommand({ pkg: PKG, activity: '.MainActivity', fileName: 'a.pdf' });
    expect(command).toContain('-a android.intent.action.VIEW');
    expect(command).toContain('-t application/pdf');
    expect(command).toContain(`-n '${PKG}/.MainActivity'`);
    for (const flag of ['--grant-read-uri-permission', '--grant-write-uri-permission', '--grant-persistable-uri-permission']) {
      expect(command).toContain(flag);
    }
    expect(command).toContain(`-d '${fileUri({ pkg: PKG, fileName: 'a.pdf' })}'`);
  });

  it('TST-019 a command as root reaches the shell as one word, also with quotes inside', () => {
    expect(asRoot('am start -d x')).toBe("su 0 sh -c 'am start -d x'");
    expect(asRoot("echo 'a b'")).toBe("su 0 sh -c 'echo '\\''a b'\\'''");
  });

  it('TST-019 the intent of "Open with" can run as the system user', () => {
    expect(asSystem('am start -d x')).toBe("su 1000 sh -c 'am start -d x'");
  });
});
