import { queryOptions } from "@tanstack/react-query";
import { getSessionState, listMembersFn } from "./auth.functions";
import { getRooms, getShopping, getTasks, getTopic, getTopics } from "./data.functions";
import { getFloorplan } from "./floorplan.functions";
import { getPushState } from "./push.functions";

// Lists refresh on their own so everyone in the home sees changes within a few seconds.
const LIVE = { refetchInterval: 5000, staleTime: 2000 } as const;

export const sessionQuery = queryOptions({ queryKey: ["session"], queryFn: () => getSessionState(), staleTime: 60_000 });
export const membersQuery = queryOptions({ queryKey: ["members"], queryFn: () => listMembersFn(), staleTime: 10_000 });
export const roomsQuery = queryOptions({ queryKey: ["rooms"], queryFn: () => getRooms(), refetchInterval: 15_000, staleTime: 2000 });
export const tasksQuery = queryOptions({ queryKey: ["tasks"], queryFn: () => getTasks(), ...LIVE });
export const shoppingQuery = queryOptions({ queryKey: ["shopping"], queryFn: () => getShopping(), ...LIVE });
export const topicsQuery = queryOptions({ queryKey: ["topics"], queryFn: () => getTopics(), ...LIVE });
export const topicQuery = (id: string) =>
  queryOptions({ queryKey: ["topic", id], queryFn: () => getTopic({ data: { id } }), ...LIVE });
export const floorplanQuery = queryOptions({ queryKey: ["floorplan"], queryFn: () => getFloorplan(), staleTime: 5000 });
export const pushQuery = queryOptions({ queryKey: ["push"], queryFn: () => getPushState(), staleTime: 30_000 });
