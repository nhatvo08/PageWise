import { RouteLoadingSkeleton } from "@/components/ui/RouteLoadingSkeleton";

export default function FlashcardsLoading() {
  return (
    <RouteLoadingSkeleton
      variant="grid"
      labelVi="Đang tải bộ thẻ nhớ..."
      labelEn="Loading flashcards..."
    />
  );
}
