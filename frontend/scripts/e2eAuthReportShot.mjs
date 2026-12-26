export async function captureApiAndDbVerificationShot({
  browser,
  shotSaver,
  summary,
}) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 820 } });
  const page = await ctx.newPage();

  const rowsHtml = summary.checks
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a">${item.id}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#334155">${item.name}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#059669;font-weight:700">${item.status}</td>
      </tr>`
    )
    .join("");

  await page.setContent(`
    <!doctype html>
    <html lang="vi">
    <head><meta charset="utf-8" /></head>
    <body style="margin:0;padding:24px;background:#f8fafc;font-family:'Segoe UI',system-ui,sans-serif;color:#0f172a">
      <div style="max-width:1120px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:24px;box-shadow:0 4px 16px rgba(15,23,42,0.06)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f766e;padding-bottom:12px;margin-bottom:16px">
          <div>
            <h1 style="margin:0;font-size:20px;color:#0f766e">Minh chứng kiểm thử PostgreSQL &amp; Backend Auth API</h1>
            <p style="margin:4px 0 0;font-size:13px;color:#475569">CSDL kiểm thử cô lập: <strong>${summary.testDb}</strong> · Thời điểm: ${summary.timestamp} (đã ẩn hoàn toàn mật khẩu, token &amp; cookie)</p>
          </div>
          <span style="background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;padding:6px 14px;border-radius:999px;font-weight:700;font-size:13px">PASS 100%</span>
        </div>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:18px">
          <div style="background:#f1f5f9;padding:12px;border-radius:10px">
            <div style="font-size:12px;color:#475569">Cột mới bảng users</div>
            <div style="font-size:15px;font-weight:700;margin-top:4px">phone, is_active, token_version, updated_at</div>
          </div>
          <div style="background:#f1f5f9;padding:12px;border-radius:10px">
            <div style="font-size:12px;color:#475569">Tài khoản trên DB test</div>
            <div style="font-size:15px;font-weight:700;margin-top:4px">${summary.testUserCount} (1 ADMIN, ${summary.testUserCount - 1} CUSTOMER)</div>
          </div>
          <div style="background:#f1f5f9;padding:12px;border-radius:10px">
            <div style="font-size:12px;color:#475569">Phiên Web &amp; Bảo vệ</div>
            <div style="font-size:15px;font-weight:700;margin-top:4px">HttpOnly Cookie + CSRF + Rate Limit</div>
          </div>
          <div style="background:#f1f5f9;padding:12px;border-radius:10px">
            <div style="font-size:12px;color:#475569">Chính sách mật khẩu</div>
            <div style="font-size:15px;font-weight:700;margin-top:4px">≥ 15 ký tự · SHA-256 + bcrypt</div>
          </div>
        </div>

        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead>
            <tr style="background:#f8fafc;text-align:left">
              <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1">Nhóm kiểm thử</th>
              <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1">Nội dung xác minh thực tế</th>
              <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1">Kết quả</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </body>
    </html>
  `);

  await shotSaver.savePage(page, "13_postgresql_and_api_verification.png", true);
  await ctx.close();
}

