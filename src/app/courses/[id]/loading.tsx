import { RouteLoadingSkeleton } from "@/components/ui/RouteLoadingSkeleton";

export default function CourseDetailLoading() {
  return (
    <RouteLoadingSkeleton
      variant="workspace"
      labelVi="Đang tải không gian môn học..."
      labelEn="Loading course workspace..."
    />
  );
}
