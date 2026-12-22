import { RouteLoadingSkeleton } from "@/components/ui/RouteLoadingSkeleton";

export default function ReaderLoading() {
  return (
    <RouteLoadingSkeleton
      variant="split"
      labelVi="Đang mở trình đọc tài liệu..."
      labelEn="Opening document reader..."
    />
  );
}
