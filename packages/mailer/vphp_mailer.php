<?php
declare(strict_types=1);

// Official Package: vphp/mailer v1.0.0 — Clean HTML email templates on top of VPHP Native TLS SMTP

function mailer_html_card(string $brand, string $heading, string $bodyHtml, string $footer = ""): string {
    $f = ($footer !== "") ? $footer : ("Отправлено через " . $brand);
    return "<!DOCTYPE html><html lang='ru'><body style='margin:0;padding:24px;background:#0f172a;font-family:sans-serif;color:#e2e8f0;'>"
        . "<div style='max-width:520px;margin:0 auto;background:#1e293b;border-radius:16px;padding:28px;border:1px solid #334155;'>"
        . "<div style='font-size:13px;font-weight:700;color:#38bdf8;margin-bottom:8px;'>" . $brand . "</div>"
        . "<h2 style='margin:0 0 14px;font-size:20px;color:#ffffff;'>" . $heading . "</h2>"
        . "<div style='font-size:14px;line-height:1.6;color:#cbd5e1;'>" . $bodyHtml . "</div>"
        . "<hr style='border:none;border-top:1px solid #334155;margin:22px 0 14px;'/>"
        . "<div style='font-size:11px;color:#94a3b8;'>" . $f . "</div>"
        . "</div></body></html>";
}

function mailer_code_email(string $brand, string $code, string $reason = "Код подтверждения входа"): string {
    $body = "<p>" . $reason . ":</p>"
        . "<div style='font-size:28px;font-weight:800;letter-spacing:6px;padding:14px 18px;background:#0f172a;border-radius:12px;text-align:center;color:#38bdf8;margin:12px 0;'>"
        . $code . "</div>"
        . "<p style='font-size:12px;color:#94a3b8;'>Никому не сообщайте этот код. Если вы не запрашивали вход, просто проигнорируйте письмо.</p>";
    return mailer_html_card($brand, $reason, $body);
}
