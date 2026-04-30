"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle, Check, X } from "lucide-react";

interface ConfirmationModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  type: "accept" | "reject";
  dontAskAgain: boolean;
  onDontAskAgainChange: (value: boolean) => void;
}

export function ConfirmationModal({
  open,
  onClose,
  onConfirm,
  type,
  dontAskAgain,
  onDontAskAgainChange,
}: ConfirmationModalProps) {
  const isAccept = type === "accept";

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-[#111118] border-border sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isAccept ? (
              <Check className="h-4 w-4 text-primary" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-400" />
            )}
            {isAccept ? "Accept Changes" : "Reject Changes"}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-sm">
            {isAccept
              ? "Are you sure you want to accept all the proposed changes? The files will be updated."
              : "Are you sure you want to reject all changes? This will revert any modifications."}
          </DialogDescription>
        </DialogHeader>

        {isAccept && (
          <div className="flex items-center gap-2 py-2">
            <Checkbox
              id="dont-ask"
              checked={dontAskAgain}
              onCheckedChange={(checked) =>
                onDontAskAgainChange(checked === true)
              }
            />
            <label
              htmlFor="dont-ask"
              className="text-xs text-muted-foreground cursor-pointer"
            >
              Don&apos;t ask again for this session
            </label>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            className="text-xs border-border"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            className={cn(
              "text-xs",
              isAccept
                ? "bg-primary text-primary-foreground hover:bg-primary/90"
                : "bg-red-500 text-white hover:bg-red-400"
            )}
            onClick={onConfirm}
          >
            {isAccept ? "Accept" : "Reject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}
