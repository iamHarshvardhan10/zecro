import { Star } from "lucide-react";

type StarRatingProps = {
  rating?: number;
  label: string;
};

export function StarRating({ rating = 5, label }: StarRatingProps) {
  return (
    <div className="flex items-center gap-2 text-xs text-ink-muted">
      <div className="flex gap-0.5" aria-label={`${rating} out of 5 stars`}>
        {Array.from({ length: 5 }, (_, index) => (
          <Star
            key={index}
            aria-hidden
            className={
              index < rating
                ? "size-3 fill-ink text-ink"
                : "size-3 text-ink-subtle"
            }
          />
        ))}
      </div>
      <span>{label}</span>
    </div>
  );
}
