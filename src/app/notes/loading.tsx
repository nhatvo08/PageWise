import { RouteLoadingSkeleton } from "@/components/ui/RouteLoadingSkeleton";

export default function NotesLoading() {
  return (
    <RouteLoadingSkeleton
      variant="workspace"
      labelVi="Đang mở kho ghi chú..."
      labelEn="Opening note vault..."
    />
  );
}
