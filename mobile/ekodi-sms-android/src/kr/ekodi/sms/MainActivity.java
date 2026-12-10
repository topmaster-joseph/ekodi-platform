package kr.ekodi.sms;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.text.DateFormat;
import java.util.Date;

/**
 * 한 화면 설정: ① 에코디에서 "앱에 바로 연결" ② 문자 받기 허용 ③ 테스트.
 * 이 앱은 문자를 보내지 않고, 휴대폰 문자함을 읽지 않으며, 받은 문자를 본인 My EKODI로만 전달한다.
 */
public final class MainActivity extends Activity {
    private static final int REQ_SMS = 7;
    private static final int NAVY = Color.rgb(0x18, 0x23, 0x3A);
    private static final int MUTED = Color.rgb(0x55, 0x60, 0x70);
    private static final int OK = Color.rgb(0x1B, 0x7F, 0x4B);
    private static final int WARN = Color.rgb(0xA6, 0x3A, 0x00);

    private LinearLayout root;
    private TextView connectState;
    private TextView permissionState;
    private TextView sendState;
    private Button openEkodi;
    private Button pasteConnect;
    private Button allowSms;
    private Button openSettings;
    private Button testSend;
    private Button disconnect;
    private boolean askedOnce;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        askedOnce = state != null && state.getBoolean("askedOnce", false);
        buildUi();
        handleLink(getIntent());
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putBoolean("askedOnce", askedOnce);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleLink(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        refresh();
        if (Store.ingestUrl(this) != null && Store.pendingCount(this) > 0) {
            new Thread(() -> { Sender.flush(this); runOnUiThread(this::refresh); }).start();
        }
    }

    // ── 연결 ────────────────────────────────────────────────────────────────
    private void handleLink(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        setIntent(new Intent(this, MainActivity.class)); // 화면 회전 때 다시 묻지 않는다.
        String url = BridgeCore.ingestUrlFromDeepLink(data.getScheme(), data.getHost(), data.getQueryParameter("url"));
        if (url == null) {
            toast("에코디 문자함 주소가 아니어서 연결하지 않았습니다.");
            return;
        }
        confirmConnect(url);
    }

    private void confirmConnect(final String url) {
        String current = Store.ingestUrl(this);
        if (url.equals(current)) {
            toast("이미 이 주소로 연결되어 있습니다.");
            return;
        }
        String message = "받는 문자를 아래 에코디 문자함으로 보냅니다.\n\n주소: " + BridgeCore.tokenLabel(url)
                + "\n\n인증번호는 휴대폰에서 먼저 가린 뒤 보냅니다."
                + "\n\n본인이 ekodi.kr/my/sms 에서 직접 만든 주소일 때만 연결하세요. 다른 사람이 보낸 링크라면 '취소'를 누르세요."
                + (current != null ? "\n\n지금 연결된 주소(" + BridgeCore.tokenLabel(current) + ")는 바뀝니다." : "");
        new AlertDialog.Builder(this)
                .setTitle("내 에코디 문자함에 연결할까요?")
                .setMessage(message)
                .setNegativeButton("취소", null)
                .setPositiveButton("연결", (d, w) -> {
                    Store.disconnect(this, null);
                    Store.connect(this, url);
                    toast("연결했습니다.");
                    refresh();
                    if (!hasSmsPermission()) requestSms();
                })
                .show();
    }

    private void pasteFromClipboard() {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        String text = null;
        if (cm != null && cm.hasPrimaryClip()) {
            ClipData clip = cm.getPrimaryClip();
            if (clip != null && clip.getItemCount() > 0 && clip.getItemAt(0).getText() != null) {
                text = clip.getItemAt(0).getText().toString();
            }
        }
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("https://ekodi.kr/my/api/sms-bridge/in/…");
        if (text != null) input.setText(text.trim());
        new AlertDialog.Builder(this)
                .setTitle("연결 주소 붙여넣기")
                .setMessage("ekodi.kr/my/sms 에서 '복사'한 주소를 붙여넣으세요.")
                .setView(input)
                .setNegativeButton("취소", null)
                .setPositiveButton("확인", (d, w) -> {
                    String url = BridgeCore.normalizeIngestUrl(input.getText().toString());
                    if (url == null) toast("에코디 문자함 주소 형식이 아닙니다.");
                    else confirmConnect(url);
                })
                .show();
    }

    // ── 권한 ────────────────────────────────────────────────────────────────
    private boolean hasSmsPermission() {
        return checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestSms() {
        askedOnce = true;
        requestPermissions(new String[]{Manifest.permission.RECEIVE_SMS}, REQ_SMS);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        refresh();
    }

    private void openAppSettings() {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null));
        startActivity(i);
    }

    // ── 테스트 ──────────────────────────────────────────────────────────────
    private void sendTest() {
        if (Store.ingestUrl(this) == null) return;
        testSend.setEnabled(false);
        sendState.setText("테스트 문자를 보내는 중…");
        Store.enqueue(this, "EKODI", "[에코디 문자앱] 연결 테스트 문자입니다. 이 문자가 보이면 설정이 끝났습니다.", System.currentTimeMillis());
        new Thread(() -> {
            int before = Store.sentCount(this);
            Sender.flush(this);
            boolean ok = Store.sentCount(this) > before;
            if (!ok) Sender.schedule(this);
            runOnUiThread(() -> {
                testSend.setEnabled(true);
                toast(ok ? "✅ 테스트 성공: 에코디 문자함을 확인하세요." : "아직 보내지 못했습니다. 인터넷이 연결되면 다시 보냅니다.");
                refresh();
            });
        }).start();
    }

    // ── 화면 ────────────────────────────────────────────────────────────────
    private void refresh() {
        String url = Store.ingestUrl(this);
        boolean connected = url != null;
        boolean permitted = hasSmsPermission();

        if (connected) {
            connectState.setText("✅ 연결됨 · " + BridgeCore.tokenLabel(url));
            connectState.setTextColor(OK);
        } else {
            connectState.setText("아직 연결되지 않았습니다.\n휴대폰 브라우저에서 ekodi.kr/my/sms 에 로그인 → '내 문자 주소 만들기' → '에코디 문자앱에 바로 연결'을 누르세요.");
            connectState.setTextColor(MUTED);
        }
        openEkodi.setVisibility(connected ? View.GONE : View.VISIBLE);
        pasteConnect.setVisibility(connected ? View.GONE : View.VISIBLE);
        disconnect.setVisibility(connected ? View.VISIBLE : View.GONE);

        if (permitted) {
            permissionState.setText("✅ 문자 받기 허용됨");
            permissionState.setTextColor(OK);
            allowSms.setVisibility(View.GONE);
            openSettings.setVisibility(View.GONE);
        } else {
            boolean blocked = askedOnce && !shouldShowRequestPermissionRationale(Manifest.permission.RECEIVE_SMS);
            permissionState.setText(blocked
                    ? "문자 권한이 막혀 있습니다. 웹에서 받은 앱은 안드로이드가 한 번 더 확인합니다:\n① 아래 '앱 정보 열기'\n② 오른쪽 위 ⋮ → '제한된 설정 허용'\n③ 권한 → SMS → '허용'"
                    : "받은 문자를 에코디로 보내려면 '문자 받기 허용'이 필요합니다. 문자를 읽거나 보내는 권한은 요청하지 않습니다.");
            permissionState.setTextColor(blocked ? WARN : MUTED);
            allowSms.setVisibility(View.VISIBLE);
            openSettings.setVisibility(blocked ? View.VISIBLE : View.GONE);
        }

        testSend.setEnabled(connected);
        StringBuilder s = new StringBuilder();
        if (connected) {
            long last = Store.lastOkAt(this);
            s.append("보낸 문자 ").append(Store.sentCount(this)).append("건");
            if (last > 0) s.append(" · 마지막 ").append(DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(new Date(last)));
            int pending = Store.pendingCount(this);
            if (pending > 0) s.append("\n보내기 대기 ").append(pending).append("건");
        }
        String err = Store.lastError(this);
        if (err != null) s.append(s.length() > 0 ? "\n" : "").append(err);
        sendState.setText(s.length() > 0 ? s.toString() : "인증번호는 보내기 전에 휴대폰에서 가리고, 에코디는 30일 뒤 자동으로 지웁니다.");
    }

    private void buildUi() {
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.rgb(0xF5, 0xF7, 0xFA));
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        final int pad = dp(20);
        root.setPadding(pad, pad, pad, pad);
        scroll.addView(root, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        // 안드로이드 15 전체화면: 상태표시줄·내비게이션 바 아래로 내용이 숨지 않게 한다.
        scroll.setOnApplyWindowInsetsListener((v, insets) -> {
            root.setPadding(pad + insets.getSystemWindowInsetLeft(), pad + insets.getSystemWindowInsetTop(),
                    pad + insets.getSystemWindowInsetRight(), pad + insets.getSystemWindowInsetBottom());
            return insets;
        });

        TextView eyebrow = text("MY EKODI · 문자 트리거", 12, MUTED, true);
        eyebrow.setLetterSpacing(0.08f);
        root.addView(eyebrow);
        TextView title = text("에코디 문자", 26, NAVY, true);
        root.addView(title);
        root.addView(text("받은 문자를 내 에코디 문자함으로 보냅니다. 문자를 보내거나 휴대폰 문자함을 읽지 않습니다.", 15, MUTED, false));

        LinearLayout c1 = card("① 에코디와 연결");
        connectState = text("", 15, MUTED, false);
        c1.addView(connectState);
        openEkodi = button("에코디에서 연결 주소 만들기", true, v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BridgeCore.SETUP_PAGE))));
        c1.addView(openEkodi);
        pasteConnect = button("복사한 주소 붙여넣기", false, v -> pasteFromClipboard());
        c1.addView(pasteConnect);

        LinearLayout c2 = card("② 문자 받기 허용");
        permissionState = text("", 15, MUTED, false);
        c2.addView(permissionState);
        allowSms = button("문자 받기 허용", true, v -> requestSms());
        c2.addView(allowSms);
        openSettings = button("앱 정보 열기", false, v -> openAppSettings());
        c2.addView(openSettings);

        LinearLayout c3 = card("③ 확인");
        sendState = text("", 15, MUTED, false);
        c3.addView(sendState);
        testSend = button("테스트 문자 보내기", true, v -> sendTest());
        c3.addView(testSend);
        c3.addView(button("에코디 문자함 열기", false, v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BridgeCore.SETUP_PAGE)))));
        disconnect = button("연결 해제", false, v -> new AlertDialog.Builder(this)
                .setTitle("연결을 해제할까요?")
                .setMessage("이 휴대폰에서 연결 주소와 아직 못 보낸 문자를 지웁니다. 에코디에서도 '해제'하면 주소가 완전히 막힙니다.")
                .setNegativeButton("취소", null)
                .setPositiveButton("해제", (d, w) -> { Store.disconnect(this, null); refresh(); })
                .show());
        c3.addView(disconnect);

        setContentView(scroll);
    }

    private LinearLayout card(String heading) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(16), dp(16), dp(12));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.WHITE);
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), Color.rgb(0xE2, 0xE6, 0xEC));
        card.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(16);
        root.addView(card, lp);
        card.addView(text(heading, 18, NAVY, true));
        return card;
    }

    private TextView text(String value, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        t.setLineSpacing(0, 1.25f);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(4), 0, dp(4));
        return t;
    }

    private Button button(String label, boolean primary, View.OnClickListener onClick) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        b.setMinHeight(dp(52));
        b.setGravity(Gravity.CENTER);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(12));
        if (primary) {
            bg.setColor(NAVY);
            b.setTextColor(Color.WHITE);
        } else {
            bg.setColor(Color.WHITE);
            bg.setStroke(dp(1), Color.rgb(0xC9, 0xD0, 0xDA));
            b.setTextColor(NAVY);
        }
        b.setBackground(bg);
        b.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(8);
        b.setLayoutParams(lp);
        return b;
    }

    private int dp(int v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }
}
