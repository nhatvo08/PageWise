# Vận hành PageWise trên Vercel

PageWise chạy Next.js trên Vercel và lưu lâu dài trong PostgreSQL được quản lý. Cấu hình này dành cho workspace cá nhân quy mô nhỏ. Không cần máy chủ Docker.

## Chuẩn bị môi trường

1. Tạo một dự án Next.js trên Vercel, chọn Node.js 22.x và thư mục gốc của repo. Bật biến hệ thống Vercel để ứng dụng nhận được `VERCEL=1`. Không đặt `PAGEWISE_STANDALONE` hoặc `PAGEWISE_DATA_DIR`. Chọn vùng chạy gần cơ sở dữ liệu.
2. Tạo hai database độc lập, ví dụ hai database Neon cho Preview và Production. Dùng database riêng, không bật API công khai cho schema `public`. Tạo tài khoản migration có quyền DDL và tài khoản ứng dụng chỉ có quyền kết nối, sử dụng schema và đọc/ghi các bảng `pw_*`. Cấu hình quyền mặc định cho bảng mới. Bật sao lưu và khôi phục theo thời điểm.
3. Đặt các biến bên dưới trong Vercel theo từng môi trường. Dùng bí mật riêng biệt. URL kết nối có dạng `postgresql://USER:PASSWORD@HOST/DB?sslmode=verify-full`. Mã hóa URL cho ký tự đặc biệt trong mật khẩu.
4. Tạo GitHub Environments tên `preview` và `production`. Chỉ cho phép nhánh `staging` và `main` tương ứng. Bật phê duyệt cho production, bảo vệ hai nhánh và yêu cầu job `check` trước khi merge. Cấu hình các secret trong từng Environment.
5. Đặt **repository variable** `PAGEWISE_DEPLOY=true` sau khi hoàn tất cấu hình. Đẩy bản thử lên `staging`, kiểm tra preview trước khi merge vào `main`. Có thể chạy lại workflow thủ công từ đúng nhánh. `vercel.json` tắt tự triển khai từ Git để tránh phát hành hai lần.

### Biến trên Vercel

Nếu dùng tích hợp Neon trên Vercel, có thể bỏ qua `PAGEWISE_DATABASE_URL` khi đã có `NEON_PROJECT_ID` và `DATABASE_URL`. PageWise dùng `sslmode=verify-full` và vẫn yêu cầu `PAGEWISE_SECRET`. Khi khởi tạo production bằng CLI, có thể truyền `--build-env PAGEWISE_MIGRATE_ON_BUILD=1` cho một lần deploy để chạy migration qua `DATABASE_URL_UNPOOLED`. Kiểm tra đúng dự án Neon trước khi chạy vì migration diễn ra trước khi chuyển tên miền. Nếu đã đặt `PAGEWISE_DATABASE_URL`, biến này được ưu tiên cho cả ứng dụng và lệnh migration. Với CI/CD, giữ quy trình migration riêng bên dưới.

| Biến | Giá trị |
| --- | --- |
| `PAGEWISE_DATABASE_URL` | URL PostgreSQL của tài khoản ứng dụng, ưu tiên endpoint có pool hỗ trợ transaction |
| `PAGEWISE_SECRET` | Khóa mã hóa API key cố định, ít nhất 32 ký tự. Tạo bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` và lưu trong kho bí mật |
| `PAGEWISE_REGISTRATION` | Mặc định mở. Dùng `closed` sau khi tạo đủ tài khoản nếu triển khai riêng |
| `PAGEWISE_PROVIDER_HOSTS` | Danh sách host HTTPS tùy chỉnh được phép dùng cho AI, phân tách bằng dấu phẩy. Chỉ thêm dịch vụ đáng tin cậy |
| `TZ` | Ví dụ `Asia/Ho_Chi_Minh` để chia ngày học |

Không dùng tiền tố `NEXT_PUBLIC_` cho khóa hay URL cơ sở dữ liệu. Không đặt API key AI dùng chung trong môi trường chạy. Người dùng tự thêm khóa trong Settings. Không thay khóa mã hóa nếu chưa có phương án mã hóa lại dữ liệu.

### GitHub Environment secrets

| Secret | Nguồn |
| --- | --- |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Team và Project Settings của Vercel |
| `VERCEL_TOKEN` | Token triển khai giới hạn trong team dự án |
| `PAGEWISE_MIGRATION_URL` | URL trực tiếp có quyền migration tới đúng database của môi trường, dùng `sslmode=verify-full` |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Protection Bypass for Automation khi URL thử nghiệm được bảo vệ |

## Kiểm tra và phát hành

- Chạy `npm ci`, `npm run check`, `npm run build`, sau đó `npm run smoke:cloud`. Kiểm thử cuối tạo PostgreSQL tạm bằng PGlite trên loopback, chạy migration hai lần, khởi động Next ở cổng 3467, kiểm tra hai tài khoản, quyền đọc, tệp nhiều phần, khởi động lại, đăng xuất và đăng nhập lại. Đặt `PAGEWISE_SMOKE_PORT` nếu cổng bận.
- Pull request chỉ chạy kiểm tra. Job phát hành cần kiểm tra thành công và quyền Environment. Job chạy `npm run db:cloud`, gửi mã nguồn cho Vercel build, kiểm tra `GET /api/health` trả 200 với `ok=true`, API ghi chú trả 401 cho khách và trang đăng nhập hiển thị. Bản production dùng [staging và promote của Vercel](https://vercel.com/docs/cli/deploying-from-cli).
- Trên preview, thử đăng ký hai tài khoản, lưu ghi chú, tải PDF lớn hơn 5 MB, mở lại sau deploy, xác minh người khác không đọc được đường dẫn trực tiếp và thử một lượt AI streaming bằng khóa thử. Kiểm tra dung lượng, độ trễ và lỗi trước khi mở đăng ký rộng rãi. PGlite không mô phỏng TLS, giới hạn mạng, lock nhiều kết nối hoặc cold start trên Vercel.
- Với thay đổi schema, sinh migration qua `npm run db:generate -- --config=drizzle.cloud.config.ts` hoặc `--config=drizzle.accounts.config.ts` cho tài khoản cục bộ. Chỉ thêm thay đổi tương thích ngược trước khi phát hành. Trì hoãn xóa cột đến khi các bản cũ đã ngừng hoạt động.

## Giám sát và khôi phục

Theo dõi HTTP 5xx, 413, 429, thời gian chờ lock, dung lượng database, số kết nối, thời gian chạy và bộ nhớ Vercel. Kiểm tra định kỳ `/api/health`. HTTP 503 có thể do thiếu biến, TLS, quyền hoặc migration. Kiểm tra log máy chủ, không đưa URL chứa mật khẩu vào báo lỗi.

Nếu probe thất bại, production chưa được promote. Nếu lỗi sau phát hành, tắt `PAGEWISE_DEPLOY`, dùng Instant Rollback trong Vercel để trở về bản tốt đã xác nhận. Rollback ứng dụng không hoàn tác migration. Nếu có hỏng dữ liệu, ngừng ghi, khôi phục bản sao sang database riêng, kiểm tra đăng nhập và tệp trước khi chuyển URL kết nối. Giữ nguyên khóa mã hóa. Chạy lại smoke và bật phát hành sau khi xử lý nguyên nhân.

## Phạm vi và giới hạn

- Mỗi tài khoản có một workspace. Email là định danh đăng nhập, chưa có xác minh email hoặc đặt lại mật khẩu qua thư. Phiên hết hạn sau 7 ngày. API đăng nhập và đăng ký giới hạn theo email và nguồn trong 15 phút. Dùng thêm Vercel Firewall nếu mở đăng ký công khai. HTTP Basic Auth tùy chọn áp dụng cả probe nên để tắt khi dùng workflow mặc định.
- PostgreSQL giữ phiên, tài khoản, bản SQLite nén và các tệp. Mỗi yêu cầu khôi phục SQLite và nhóm tệp cần dùng trong thư mục tạm riêng, đóng SQLite và ghi các thay đổi trong transaction trước khi hoàn tất. Các thao tác ghi cùng tài khoản chạy tuần tự, chờ khóa tối đa 15 giây. Giới hạn 96 MiB cho mỗi workspace tính cả SQLite chưa nén. Workspace lớn sẽ tốn băng thông và tăng độ trễ. Đo tải thực tế trước khi mở rộng.
- Thư viện và khóa học hỗ trợ tài liệu tối đa 50 MiB bằng các phần 3 MiB. Mỗi tài khoản có một lượt tải nhiều phần đang chờ, hết hạn sau 15 phút và được dọn khi có lượt tải tiếp theo. Các API khác như nhập ZIP, ảnh ghi chú, đính kèm chat và phản hồi không stream vẫn chịu [giới hạn payload của Vercel](https://vercel.com/docs/functions/limitations).
- Luồng AI phải hoàn tất trong thời gian chạy của Function. Chức năng theo dõi, dừng và nối lại luồng chat dùng bộ nhớ tiến trình, có thể mất khi chuyển instance. Đồng bộ thư mục máy chủ bị chặn. Dùng nhập/xuất vault. Web Clipper cần phiên đăng nhập hoặc cặp `PAGEWISE_CLIPPER_TOKEN` và `PAGEWISE_CLIPPER_OWNER_ID` xác định đúng UUID người nhận.

## Nâng cấp bản cục bộ

Ứng dụng không tự gán dữ liệu cũ cho tài khoản đăng ký đầu tiên. Sao lưu toàn bộ thư mục dữ liệu khi ứng dụng đã dừng. Đăng ký tài khoản, dừng ứng dụng, xác định UUID bằng `SELECT id, email FROM pw_users` trong `accounts.db`. Sao chép bản sao nhất quán của `pagewise.db`, `.secret` và các thư mục tài sản cũ vào `workspaces/<uuid>/` trống, giữ nguyên biến khóa nếu từng sử dụng. Không ghi đè workspace đã có dữ liệu. Với cloud, dùng xuất/nhập vault và tải lại tài liệu. Việc triển khai không tự di chuyển dữ liệu cũ lên mạng.
