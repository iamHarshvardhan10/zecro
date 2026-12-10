import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import type { Testimonial } from "@/types";

function getInitials(name: string) {
  return name
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function TestimonialCard({ testimonial }: { testimonial: Testimonial }) {
  return (
    <Card className="h-full min-h-56 justify-between rounded-2xl bg-white shadow-[0_1px_0_rgba(0,0,0,0.02)] ring-border">
      <CardContent>
        <blockquote className="max-w-[16rem] text-sm leading-relaxed text-ink">
          {testimonial.quote}
        </blockquote>
      </CardContent>

      <CardFooter className="items-end justify-between border-t-0 bg-transparent">
        <div>
          <p className="text-sm text-ink">{testimonial.name}</p>
          <p className="text-xs text-ink-subtle">{testimonial.role}</p>
        </div>
        <Avatar className="rounded-lg after:rounded-lg">
          <AvatarFallback className="rounded-lg bg-surface text-xs text-ink-muted">
            {getInitials(testimonial.name)}
          </AvatarFallback>
        </Avatar>
      </CardFooter>
    </Card>
  );
}
