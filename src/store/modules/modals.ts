import { createAction, createSlice } from "@reduxjs/toolkit";
import type { ModalProps, ModalType, RootState } from "@/lib/types";
import { initialModalsState } from "@/store/defaults";

const showModal = createAction<{
  modalType: ModalType | null;
  props?: ModalProps;
}>("SHOW_MODAL");
const hideModal = createAction("HIDE_MODAL");

const modalsSlice = createSlice({
  name: "modals",
  initialState: initialModalsState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(showModal, (state, action) => {
        state.modalType = action.payload.modalType;
        state.props = action.payload.props;
      })
      .addCase(hideModal, () => ({ ...initialModalsState }));
  },
});

export default modalsSlice.reducer;

export const openModal = (modalType: ModalType | null, props?: ModalProps) =>
  showModal({ modalType, props });

export const closeModal = hideModal;

export const modalTypeSelector = (
  state: Partial<Pick<RootState, "modals">>,
): ModalType | null => state.modals?.modalType ?? null;

export const modalPropsSelector = (
  state: Partial<Pick<RootState, "modals">>,
): ModalProps | undefined => state.modals?.props;
