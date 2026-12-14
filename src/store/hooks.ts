import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "@/lib/types";
import type { AppDispatch } from "@/store/thunk";

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
