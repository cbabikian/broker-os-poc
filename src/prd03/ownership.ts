import type { Actor, ScopedItem } from "./types";

export const isOwner = (item: ScopedItem, user: Actor) => !!item.ownerPersonId && item.ownerPersonId === user.person.id;
