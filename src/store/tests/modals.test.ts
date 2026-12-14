import { describe, expect, test } from "vitest";
import type { ModalType, RootState } from "@/lib/types";
import reducer, {
  closeModal,
  modalPropsSelector,
  modalTypeSelector,
  openModal,
} from "@/store/modules/modals";

const initialState = {
  modalType: null,
};

test("reducer should return initial state", () => {
  const state = reducer(undefined, { type: "@@INIT" });
  expect(state).toEqual(initialState);
});

describe("modals actions", () => {
  const SHOW_MODAL = "SHOW_MODAL";
  const HIDE_MODAL = "HIDE_MODAL";

  test("should set modal to be shown", () => {
    const modalPayload = {
      modalType: "TEST_MODAL",
      props: {
        a: "b",
        c: "d",
      },
    };
    const state = reducer(initialState as { modalType: ModalType | null }, {
      type: SHOW_MODAL,
      payload: modalPayload,
    });

    expect(state).toHaveProperty("modalType", modalPayload.modalType);
    expect(state).toHaveProperty("props", modalPayload.props);
  });

  test("should reset and hide modal", () => {
    const modalPayload = {
      modalType: "TEST_MODAL",
      props: {
        a: "b",
        c: "d",
      },
    };
    let state = reducer(initialState, {
      type: SHOW_MODAL,
      payload: modalPayload,
    });

    state = reducer(state, {
      type: HIDE_MODAL,
    });

    expect(state).toEqual(initialState);
  });

  test("should open and close via action creators", () => {
    let state = reducer(
      initialState,
      openModal("SETTINGS_MODAL", { exchangeName: "CoinMate" }),
    );
    expect(state.modalType).toBe("SETTINGS_MODAL");
    expect(state.props).toEqual({ exchangeName: "CoinMate" });

    state = reducer(state, closeModal());
    expect(state).toEqual(initialState);
  });
});

describe("modals selectors", () => {
  const testState = {
    modals: {
      modalType: "TEST_MODAL" as ModalType,
      props: {
        a: "b",
      },
    },
  } satisfies Pick<RootState, "modals">;

  test("should select modalType", () => {
    const res = modalTypeSelector(testState);
    expect(res).toEqual(testState.modals.modalType);
  });

  test("should select modal props", () => {
    const res = modalPropsSelector(testState);
    expect(res).toEqual(testState.modals.props);
  });
});
