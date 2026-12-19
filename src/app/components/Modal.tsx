import { useClickOutside } from "@/hooks/useClickOutside";
import { X } from "lucide-react";
import { useEffect } from "react";

export function Modal({
  isOpen,
  children,
  onClose,
}: {
  isOpen: boolean;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useClickOutside<HTMLDivElement>(onClose);

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }

    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  return (
    <div className="fixed inset-0 bg-black/20 dark:bg-black/50 backdrop-blur-md flex justify-center items-center">
      <div
        ref={ref}
        className="dark:bg-zinc-800/80 bg-white/70 shadow-lg dark:text-white px-8 pt-14 pb-4 md:rounded-lg relative md:w-180 md:h-160 w-full h-full rounded-none overflow-y-auto"
      >
        <X
          className="absolute top-6 right-6 hover:cursor-pointer text-gray-500 dark:hover:text-white hover:text-gray-900"
          onClick={onClose}
        />
        {children}
      </div>
    </div>
  );
}
