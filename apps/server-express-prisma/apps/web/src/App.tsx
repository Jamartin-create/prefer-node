import { RouterProvider } from "react-router-dom";
import { router } from "./router";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";

export function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <RouterProvider router={router} />
      <Toaster />
    </ThemeProvider>
  );
}
