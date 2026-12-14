"use client";

import { useCallback, useState } from "react";
import Navbar from "@/components/Navbar";
import {
  activeFilterSelector,
  resetFilters,
  serviceWorkerIsUpdatedSelector,
} from "@/store/modules/core";
import { openModal } from "@/store/modules/modals";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { MODAL_TYPES } from "@/lib/constants";

export default function NavbarContainer() {
  const dispatch = useAppDispatch();
  const showUpdate = useAppSelector(serviceWorkerIsUpdatedSelector);
  const isActiveFilter = useAppSelector(activeFilterSelector);
  const [burgerIsActive, setBurgerMenuActive] = useState(false);

  const handleToggleBurgerMenu = useCallback(() => {
    setBurgerMenuActive((state) => !state);
  }, []);

  const openSettingsModal = useCallback(() => {
    dispatch(openModal(MODAL_TYPES.SETTINGS_MODAL));
  }, [dispatch]);

  const handleResetFilter = useCallback(() => {
    dispatch(resetFilters());
  }, [dispatch]);

  const refresh = useCallback(() => {
    window.location.reload();
  }, []);

  return (
    <Navbar
      showUpdate={showUpdate}
      isActiveFilter={isActiveFilter}
      refresh={refresh}
      handleResetFilter={handleResetFilter}
      burgerIsActive={burgerIsActive}
      handleToggleBurgerMenu={handleToggleBurgerMenu}
      openSettingsModal={openSettingsModal}
    />
  );
}
