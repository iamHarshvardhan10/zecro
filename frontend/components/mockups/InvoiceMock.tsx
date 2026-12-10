import { cn } from "@/lib/utils";

const LINE_ITEMS = [
  { item: "Brand strategy", qty: 1, price: "$2,400" },
  { item: "Website design", qty: 1, price: "$4,800" },
  { item: "Content setup", qty: 3, price: "$900" },
];

/** Compact invoice card. Used in the benefits grid and the hero preview. */
export function InvoiceMock({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "rounded-xl bg-white p-4 text-[10px] text-ink shadow-[0_20px_60px_-20px_rgba(20,20,20,0.25)] select-none",
        className,
      )}
    >
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium">Invoice</p>
        <p className="text-ink-subtle">#INV-2048</p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div>
          <p className="text-[9px] text-ink-subtle">Billed to</p>
          <p className="font-medium">Acme Studio</p>
          <p className="text-ink-muted">hello@acme.co</p>
        </div>
        <div className="text-right">
          <p className="text-[9px] text-ink-subtle">Due date</p>
          <p className="font-medium">Jun 30, 2026</p>
        </div>
      </div>

      <table className="mt-3 w-full text-left">
        <thead className="text-[9px] text-ink-subtle">
          <tr>
            <th className="pb-1 font-normal">Item</th>
            <th className="pb-1 font-normal">Qty</th>
            <th className="pb-1 text-right font-normal">Price</th>
          </tr>
        </thead>
        <tbody>
          {LINE_ITEMS.map((line) => (
            <tr key={line.item} className="border-t border-border">
              <td className="py-1">{line.item}</td>
              <td className="py-1">{line.qty}</td>
              <td className="py-1 text-right">{line.price}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 flex justify-between border-t border-border pt-2 font-semibold">
        <span>Total</span>
        <span>$8,100</span>
      </div>
    </div>
  );
}
