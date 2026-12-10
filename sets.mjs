export function readSharedBuild(hash) {
  if (!hash || hash.length > 250000) return null;
  try {
    const build = JSON.parse(decodeURIComponent(hash.slice(1)));
    return build?.settings && Array.isArray(build.picks) ? build : null;
  } catch {
    return null;
  }
}

export function buildLink(location, build) {
  const url = new URL(location);
  url.search = "";
  url.hash = encodeURIComponent(JSON.stringify(build));
  return url.href;
}

// One record per set lets two tabs edit different sets independently.
export function setLibrary(storage) {
  const prefix = "gm-set-v2:";
  const memory = new Map();
  function read(key) {
    try { return JSON.parse(storage?.getItem(key) ?? "null") ?? memory.get(key); }
    catch { return memory.get(key); }
  }
  function write(key, data) {
    memory.set(key, data);
    try { storage?.setItem(key, JSON.stringify(data)); } catch {}
  }
  function list(profile) {
    const ids = read(prefix + "list:" + profile);
    return Array.isArray(ids) ? ids.filter(id => typeof id === "string") : [];
  }
  function create(build, name) {
    const profile = build.settings.profile;
    const id = crypto.randomUUID();
    write(prefix + id, {...build, name});
    write(prefix + "list:" + profile, [...list(profile), id]);
    return id;
  }
  return {
    list, create,
    get: id => read(prefix + id),
    put: (id, build) => write(prefix + id, build),
    last: profile => read(prefix + "active:" + profile),
    profile: () => read(prefix + "profile"),
    legacy: () => read("gm-build-v1"),
    activate(profile, id) {
      write(prefix + "active:" + profile, id);
      write(prefix + "profile", profile);
    }
  };
}
