"use client";

import { Input } from "@/components/ui/Input";
import { IconEye, IconEyeOff } from "@tabler/icons-react";
import { useState } from "react";

type Props = React.ComponentProps<typeof Input>;

export function PasswordInput(props: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className="pr-10" />
      <button
        type="button"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-foreground"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        tabIndex={-1}
      >
        {visible ? (
          <IconEyeOff className="h-4 w-4" stroke={1.75} />
        ) : (
          <IconEye className="h-4 w-4" stroke={1.75} />
        )}
      </button>
    </div>
  );
}