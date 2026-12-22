import { RouteLoadingSkeleton } from "@/components/ui/RouteLoadingSkeleton";

export default function ChatLoading() {
  return (
    <RouteLoadingSkeleton
      variant="workspace"
      labelVi="Đang mở AI Chat..."
      labelEn="Opening AI Chat..."
    />
  );
}
