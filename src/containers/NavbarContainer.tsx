import { useCallback } from "react";
import Navbar from "@/components/Navbar";
import { activeFilterSelector, resetFilters } from "@/store/modules/core";
import { openModal } from "@/store/modules/modals";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { MODAL_TYPES } from "@/lib/constants";

export default function NavbarContainer() {
  const dispatch = useAppDispatch();
  const isActiveFilter = useAppSelector(activeFilterSelector);

  const openSettingsModal = useCallback(() => {
    dispatch(openModal(MODAL_TYPES.SETTINGS_MODAL));
  }, [dispatch]);

  const handleResetFilter = useCallback(() => {
    dispatch(resetFilters());
  }, [dispatch]);

  return (
    <Navbar
      isActiveFilter={isActiveFilter}
      handleResetFilter={handleResetFilter}
      openSettingsModal={openSettingsModal}
    />
  );
}
