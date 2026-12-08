import * as React from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";

import { cn } from "lib/utils";
import { Button } from "components/ui/Button";
import { Calendar } from "components/ui/Calendar";
import { Popover, PopoverContent, PopoverTrigger } from "components/ui/Popover";

export function DatePicker({
  date,
  setDate,
  className,
  placeholder = "Pick a date",
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant={"outline"}
          // Added h-10 and changed text size for better alignment with standard forms
          className={cn(
            "w-full justify-start text-left font-normal h-10",
            !date && "text-muted-foreground",
            className,
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {date ? format(date, "PPP") : <span>{placeholder}</span>}
        </Button>
      </PopoverTrigger>
      {/* Changed: Removed p-0 and w-auto. 
                Added w-full and a min-width to prevent the calendar from collapsing 
            */}
      <PopoverContent
        className="w-full min-w-[320px] p-3"
        align="start"
        sideOffset={4}
      >
        <Calendar
          mode="single"
          selected={date}
          onSelect={setDate}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
