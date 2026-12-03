import { billRemaining, deriveOccurrences, type BillsData } from "@/lib/bills";
import { shiftDate } from "./finance";

export function billReminders(data: BillsData, date: string) {
  const previous = shiftDate(date, -1);
  return deriveOccurrences(data.schedules, data.payments, date, date.slice(0, 7))
    .filter(bill => (bill.state === "Due" || bill.state === "Overdue") && billRemaining(bill) > 0 &&
      (bill.dueDate === date || bill.dueDate === previous))
    .map(bill => {
      const kind = bill.dueDate === date ? "today" : "overdue";
      // No amount or payment data crosses the notification boundary.
      return { occurrence: bill.id, kind, title: bill.name.trim().slice(0, 58) + (kind === "today" ? " is due today" : " is overdue") };
    });
}
