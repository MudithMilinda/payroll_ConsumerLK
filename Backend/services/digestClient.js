const crypto = require("crypto");

/**
 * Native CommonJS Digest Client compatible with Node.js built-in fetch & pkg binaries
 */
const parseAuthHeader = (raw, field, trim = true) => {
  const regex = new RegExp(`${field}=("[^"]*"|[^,]*)`, "i");
  const match = regex.exec(raw);
  if (match) {
    return trim ? match[1].replace(/[\s"]/g, "") : match[1];
  }
  return null;
};

class DigestClient {
  constructor(user, password, options = {}) {
    this.user = user || "";
    this.password = password || "";
    this.options = options;
    this.digest = { nc: 0, algorithm: options.algorithm || "MD5", realm: "" };
    this.hasAuth = false;
  }

  hash(data, algorithm = "MD5") {
    const algo = algorithm.toLowerCase().replace("-sess", "").replace("-", "");
    const hashAlgo = algo.includes("sha256") ? "sha256" : algo.includes("sha512") ? "sha512" : "md5";
    return crypto.createHash(hashAlgo).update(data).digest("hex");
  }

  makeNonce(length = 32) {
    return crypto.randomBytes(Math.ceil(length / 2)).toString("hex").slice(0, length);
  }

  parseAuth(authHeader) {
    if (!authHeader || authHeader.length < 5) {
      this.hasAuth = false;
      return;
    }

    this.hasAuth = true;
    this.digest.scheme = authHeader.split(/\s/)[0];
    this.digest.realm = (parseAuthHeader(authHeader, "realm", false) || "").replace(/["]/g, "");
    this.digest.qop = this.parseQop(authHeader);
    this.digest.opaque = parseAuthHeader(authHeader, "opaque");
    this.digest.nonce = parseAuthHeader(authHeader, "nonce") || "";
    this.digest.cnonce = this.makeNonce(32);
    this.digest.nc++;
  }

  parseQop(rawAuth) {
    const qop = parseAuthHeader(rawAuth, "qop");
    if (qop !== null) {
      const qops = qop.split(",");
      if (qops.includes("auth")) return "auth";
      if (qops.includes("auth-int")) return "auth-int";
    }
    return null;
  }

  addAuth(url, options = {}) {
    const opts = { ...options, headers: { ...(options.headers || {}) } };
    if (!this.hasAuth) return opts;

    const urlObj = new URL(url);
    const uri = urlObj.pathname + urlObj.search;
    const method = (opts.method || "GET").toUpperCase();

    const ha1 = this.hash(`${this.user}:${this.digest.realm}:${this.password}`);
    const ha2 = this.hash(`${method}:${uri}`);
    const ncString = String(this.digest.nc).padStart(8, "0");

    let response;
    if (this.digest.qop) {
      response = this.hash(`${ha1}:${this.digest.nonce}:${ncString}:${this.digest.cnonce}:${this.digest.qop}:${ha2}`);
    } else {
      response = this.hash(`${ha1}:${this.digest.nonce}:${ha2}`);
    }

    const opaqueString = this.digest.opaque ? `opaque="${this.digest.opaque}",` : "";
    const qopString = this.digest.qop ? `qop=${this.digest.qop},` : "";

    const header = `${this.digest.scheme} username="${this.user}",realm="${this.digest.realm}",` +
      `nonce="${this.digest.nonce}",uri="${uri}",${opaqueString}${qopString}` +
      `algorithm=${this.digest.algorithm || "MD5"},response="${response}",nc=${ncString},cnonce="${this.digest.cnonce}"`;

    opts.headers["Authorization"] = header;
    return opts;
  }

  async fetch(url, options = {}) {
    const fetchFn = globalThis.fetch;
    if (typeof fetchFn !== "function") {
      throw new Error("Native global fetch is not supported in this Node.js environment.");
    }

    // First attempt (or retry with current digest params)
    let resp = await fetchFn(url, this.addAuth(url, options));

    if (resp.status === 401) {
      const authHeader = resp.headers.get("www-authenticate");
      if (authHeader) {
        this.parseAuth(authHeader);
        if (this.hasAuth) {
          resp = await fetchFn(url, this.addAuth(url, options));
        }
      }
    } else {
      this.digest.nc++;
    }

    return resp;
  }
}

module.exports = { DigestClient };
