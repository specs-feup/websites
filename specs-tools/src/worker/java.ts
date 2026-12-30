// Stands in for the part of the "java" npm package that Lara uses. Server.java describes how values are written.
import { request } from "./rpc.ts";

const HANDLE = Symbol("handle");
type JavaObject = { [HANDLE]: number; [member: string]: unknown };
/** A static member or an instance member of a Java class. Its type is only known by the caller. */
type Loose = ReturnType<typeof JSON.parse>;

interface JavaClass {
  prototype: object;
  methods: string[];
  statics: { name: string; final: boolean }[];
}

const classes = new Map<number, JavaClass>();
const imported = new Map<string, Loose>();
const freed: number[] = [];
const garbage = new FinalizationRegistry<number>(handle => freed.push(handle));

const isJava = (value: unknown): value is JavaObject => (typeof value === "object" || typeof value === "function") && value !== null && HANDLE in value;
const text = (s: string) => `${s.length}:${s}`;
const list = (values: unknown[]) => `${values.length};${values.map(encode).join("")}`;

function encode(value: unknown): string {
  if (value === null || value === undefined) return "n";
  if (typeof value === "boolean") return value ? "b1" : "b0";
  if (typeof value === "bigint") return `l${value};`;
  if (typeof value === "string") return "s" + text(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || Object.is(value, -0)) return `d${value};`;
    return (value | 0) === value ? `i${value};` : `l${value};`;
  }
  if (isJava(value)) return `o${value[HANDLE]};`;
  if (Array.isArray(value)) return "a" + list(value);
  if (ArrayBuffer.isView(value)) return "a" + list(Array.from(value as Uint8Array));
  if (value instanceof String || value instanceof Number || value instanceof Boolean) return encode(value.valueOf());
  throw new TypeError("Cannot pass this value to Java: " + Object.prototype.toString.call(value));
}

let reply: string, at: number;
const until = (end: string) => {
  const from = at;
  at = reply.indexOf(end, from) + 1;
  return reply.slice(from, at - 1);
};

function decode(): Loose {
  for (;;) {
    switch (reply[at++]) {
      case "n": return null;
      case "u": return undefined;
      case "b": return reply[at++] === "1";
      case "i": case "d": return Number(until(";"));
      case "s": {
        const length = Number(until(":"));
        return reply.slice(at, (at += length));
      }
      case "a": return Array.from({ length: Number(until(";")) }, decode);
      case "c": defineClass(); break; // comes before the first object of a class
      case "o": {
        const handle = Number(until(","));
        return wrap(handle, Number(until(";")));
      }
      case "e": { // same shape as the npm package: an Error whose cause is the Java exception
        const trace = decode();
        throw new Error("Error running instance method\n" + trace, { cause: decode() });
      }
      default: throw new Error(`Bad reply from Java at ${at}: ${reply.slice(0, 80)}`);
    }
  }
}

function send(operation: string) {
  if (freed.length > 500) {
    const handles = freed.splice(0);
    request(`X${handles.length};${handles.map(h => h + ";").join("")}`);
  }
  reply = request(operation);
  at = 0;
  return decode();
}

function defineClass() {
  const id = Number(until(",")), name = "nodeJava_" + until(",").replaceAll(".", "_"), methods = until(",").split(" ").filter(Boolean), fields = until(";").split(" ").filter(Boolean);
  const { prototype } = { [name]: function () {} }[name]; // Lara recognises Java objects by this name
  for (const method of methods)
    define(prototype, method, { writable: true, value(this: JavaObject, ...args: unknown[]) { return send(`M${this[HANDLE]};${text(method)}${list(args)}`); } });
  const statics = [];
  for (const field of fields) { // "-" instance, "+" static, "!" static and final
    const name = field.slice(1);
    if (field[0] !== "-") statics.push({ name, final: field[0] === "!" });
    else define(prototype, name, {
      get(this: JavaObject) { return send(`G${this[HANDLE]};0;${text(name)}`); },
      set(this: JavaObject, value) { send(`P${this[HANDLE]};0;${text(name)}${encode(value)}`); },
    });
  }
  classes.set(id, { prototype, methods, statics });
}

const define = (target: object, name: string, descriptor: PropertyDescriptor) => Object.defineProperty(target, name, { configurable: true, enumerable: true, ...descriptor });

function wrap(handle: number, classId: number) {
  const object = Object.create(classes.get(classId)!.prototype);
  Object.defineProperty(object, HANDLE, { value: handle });
  garbage.register(object, handle);
  return object;
}

function importClass(name: string) {
  if (imported.has(name)) return imported.get(name);
  reply = request(`I${text(name)}`);
  at = 0;
  if (reply[0] === "e") decode();
  if (reply[at] === "c") { at++; defineClass(); }
  at++;
  const handle = Number(until(",")), { methods, statics } = classes.get(Number(until(";")))!;

  const type = function (...args: unknown[]) { return send(`N${handle};${list(args)}`); };
  Object.defineProperty(type, HANDLE, { value: handle });
  for (const method of methods) {
    const call = (...args: unknown[]) => send(`S${handle};${text(method)}${list(args)}`);
    define(type, method, { writable: true, value: call });
    if (!methods.includes(method + "P")) define(type, method + "P", { writable: true, value: async (...args: unknown[]) => call(...args) });
  }
  for (const { name, final } of statics) {
    let value: unknown, known = false;
    define(type, name, {
      get() {
        if (!known) value = send(`G${handle};1;${text(name)}`);
        known = final;
        return value;
      },
      set(value) { send(`P${handle};1;${text(name)}${encode(value)}`); },
    });
  }
  define(type, "class", { get: () => send(`C${handle};`) });
  imported.set(name, type);
  return type;
}

export default {
  classpath: [],
  asyncOptions: {},
  async ensureJvm() {},
  stop() {},
  import: importClass,
  instanceOf: (value: unknown, name: string) => isJava(value) && send(`T${text(name)}${encode(value)}`),
};

/** File operations, for node/fs.ts */
export const file = (operation: string, path: string, content?: string) => send(`F${text(operation)}${text(path)}${content === undefined ? "" : text(content)}`);
export const forgetLastRun = () => { send("R"); };
