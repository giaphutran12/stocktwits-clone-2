import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** "@name", or nothing for people who never chose one and only have their Clerk id. */
export function handleOf(username: string | null | undefined): string {
  return username && !/^user_\w{20,}$/.test(username) ? `@${username}` : ""
}
