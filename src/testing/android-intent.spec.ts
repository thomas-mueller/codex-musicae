// @vitest-environment node
import { asRoot, asSystem, DEVICE_FOLDER, devicePath, documentUri, shellQuote, viewPdfCommand } from '../../scripts/lib/android-intent.mjs';

describe('commands of the native suite', () => {
  it('TST-019 a pushed file is addressed in the documents provider by its volume and its path', () => {
    expect(devicePath('a.pdf')).toBe(`${DEVICE_FOLDER}/a.pdf`);
    expect(documentUri('a.pdf')).toBe('content://com.android.externalstorage.documents/document/primary%3ADownload%2Fa.pdf');
  });

  it('TST-019 a file name with a space or a bracket is encoded and quoted', () => {
    expect(documentUri('a b(2).pdf')).toContain(encodeURIComponent('Download/a b(2).pdf'));
    expect(shellQuote('a b(2).pdf')).toBe("'a b(2).pdf'");
  });

  it('TST-019 a single quote cannot end the quoting', () => {
    expect(shellQuote("it's")).toBe("'it'\\''s'");
  });

  it('TST-019 the open command is a VIEW intent for the main activity, with the grants that let the app keep and write the file', () => {
    const command = viewPdfCommand({ pkg: 'app.web.example', activity: '.MainActivity', fileName: 'a.pdf' });
    expect(command).toContain('-a android.intent.action.VIEW');
    expect(command).toContain('-t application/pdf');
    expect(command).toContain("-n 'app.web.example/.MainActivity'");
    for (const flag of ['--grant-read-uri-permission', '--grant-write-uri-permission', '--grant-persistable-uri-permission']) {
      expect(command).toContain(flag);
    }
    expect(command).toContain(`-d '${documentUri('a.pdf')}'`);
  });

  it('TST-019 a command as root reaches the shell as one word, also with quotes inside', () => {
    expect(asRoot('am start -d x')).toBe("su 0 sh -c 'am start -d x'");
    expect(asRoot("echo 'a b'")).toBe("su 0 sh -c 'echo '\\''a b'\\'''");
  });

  it('TST-019 the intent of "Open with" runs as the system user, which always grants the file to the app', () => {
    expect(asSystem('am start -d x')).toBe("su 1000 sh -c 'am start -d x'");
  });
});
