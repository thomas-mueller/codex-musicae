package app.web.codexmusicae;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * The "save to device" entry of the share sheet (EXP-009): the user chooses a place in the system dialog and the shared file
 * is copied there. Not exported: only the sheet this app opens leads here.
 */
public class SaveToDeviceActivity extends Activity {
    static final String EXTRA_NAME = "name";
    private static final int REQUEST_CREATE = 1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (savedInstanceState != null) {
            return; // the dialog is already open; its answer still arrives
        }
        Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        create.addCategory(Intent.CATEGORY_OPENABLE);
        create.setType("application/pdf");
        create.putExtra(Intent.EXTRA_TITLE, sharedName());
        startActivityForResult(create, REQUEST_CREATE);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        Uri target = data == null ? null : data.getData();
        if (requestCode != REQUEST_CREATE || resultCode != RESULT_OK || target == null) {
            finish();
            return;
        }
        File source = new File(new File(getCacheDir(), DocumentAccessPlugin.SEND_DIR), sharedName());
        ContentResolver resolver = getApplicationContext().getContentResolver();
        new Thread(() -> {
            boolean saved = write(resolver, source, target);
            runOnUiThread(() -> {
                if (!saved) {
                    DocumentAccessPlugin.reportSendFailure();
                }
                finish();
            });
        }).start();
    }

    private String sharedName() {
        return DocumentAccessPlugin.safeName(getIntent().getStringExtra(EXTRA_NAME));
    }

    /** False when nothing complete was written; the new, empty or partial document is then removed. */
    private static boolean write(ContentResolver resolver, File source, Uri target) {
        try (InputStream in = new FileInputStream(source); OutputStream out = resolver.openOutputStream(target, "wt")) {
            if (out != null) {
                DocumentAccessPlugin.copy(in, out);
                return true;
            }
        } catch (IOException | SecurityException e) {
            // removed below
        }
        try {
            DocumentsContract.deleteDocument(resolver, target);
        } catch (FileNotFoundException | RuntimeException e) {
            // the provider does not delete: the empty document stays
        }
        return false;
    }
}
