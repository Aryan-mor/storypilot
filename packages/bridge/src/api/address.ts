import { APP_HOST } from "@packages/protocol/address";

export const API_PORT = 47_652;
export const apiUrl = (port: number): string => `http://${APP_HOST}:${port}/v1`;
