import { JsonClient } from '../core/http';
import { OpenMeteo } from '../core/openmeteo';

const client = new JsonClient((url) => fetch(url));
export const services = { client, openMeteo: new OpenMeteo(client) };
export type Services = typeof services;
