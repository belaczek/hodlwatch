"use client";

import type { ReactNode } from "react";
import { Toaster } from "sonner";
import NavbarContainer from "@/containers/NavbarContainer";
import Footer from "@/components/Footer";
import ModalContainer from "@/containers/ModalContainer";

interface AppLayoutProps {
  children: ReactNode;
}

/**
 * Main screen wrapper
 */
export default function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <NavbarContainer />
      <h1 className="sr-only">hodl.watch portfolio tracker</h1>
      <main className="flex-1">{children}</main>
      <Footer />
      <ModalContainer />
      <Toaster position="top-right" richColors closeButton theme="light" />
    </div>
  );
}
