-- The day of the month a recurring invoice was set up for, so one on the 31st goes back to the 31st
-- after a shorter month. Null (schedules made before this): the day of nextDate.
ALTER TABLE "RecurringInvoice" ADD COLUMN "dayOfMonth" INTEGER;
