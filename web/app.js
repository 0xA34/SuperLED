"use strict";
const $ = (id) => document.getElementById(id),
  el = (s, c = document) => c.querySelector(s),
  all = (s, c = document) => [...c.querySelectorAll(s)];
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const S = {
  user: null,
  unit: "",
  units: [],
  tab: "overview",
  devices: [],
  media: [],
  plan: null,
  config: null,
  epoch: 0,
  dirty: false,
};
const tabs = [
  ["overview", "◉", "Tổng quan"],
  ["devices", "▣", "Thiết bị"],
  ["media", "▧", "Kho nội dung"],
  ["plans", "▦", "Lịch phát"],
  ["notices", "◈", "Thông báo"],
  ["reports", "▤", "Báo cáo"],
  ["settings", "⚙", "Quản trị"],
];
let cid = "",
  timer,
  modalSave,
  refreshing,
  blobUrls = [];
const statuses = {
  ready: "Sẵn sàng",
  error: "Lỗi",
  queued: "Chờ xử lý",
  processing: "Đang xử lý",
  window: "Chờ khung tải",
  waiting: "Đang chờ",
  downloading: "Đang tải",
  pending: "Chờ thiết bị",
  received: "Đã nhận",
  playing: "Đang phát",
  ended: "Đã kết thúc",
  complete: "Hoàn tất",
  unknown: "Chưa xác định",
  interrupted: "Bị ngắt",
  offline: "Mất kết nối",
  late: "Trễ lịch",
  super: "Super Admin",
  admin: "Quản trị đơn vị",
  operator: "Vận hành",
};
const status = (s) => statuses[s] || s || "—",
  pill = (s, c = "") => '<span class="pill ' + c + '">' + esc(s) + "</span>",
  stamp = (x) => (x ? new Date(x).toLocaleString("vi-VN") : "—"),
  size = (n) =>
    n >= 1073741824
      ? (n / 1073741824).toFixed(1) + " GB"
      : n >= 1048576
        ? (n / 1048576).toFixed(1) + " MB"
        : n > 0
          ? Math.ceil(n / 1024) + " KB"
          : "0 B";
const action = (text, fn, id = "", cls = "") =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  fn +
  '" data-id="' +
  esc(id) +
  '">' +
  esc(text) +
  "</button>";
const options = (vals, selected = "") =>
  vals
    .map(
      ([v, t]) =>
        '<option value="' +
        esc(v) +
        '" ' +
        (String(v) === String(selected) ? "selected" : "") +
        ">" +
        esc(t) +
        "</option>",
    )
    .join("");
const field = (label, name, value = "", type = "text", attrs = "") =>
  "<label>" +
  esc(label) +
  '<input type="' +
  type +
  '" name="' +
  name +
  '" value="' +
  esc(value) +
  '" ' +
  attrs +
  "></label>";
const select = (label, name, opts, v = "") =>
  "<label>" +
  esc(label) +
  '<select name="' +
  name +
  '">' +
  options(opts, v) +
  "</select></label>";
const heading = (h, sub = "", buttons = "") =>
  '<div class="heading"><div><h1>' +
  esc(h) +
  "</h1>" +
  (sub ? '<p class="muted">' + esc(sub) + "</p>" : "") +
  '</div><div class="actions">' +
  buttons +
  "</div></div>";
const card = (h, body) =>
  '<section class="card"><h2>' + esc(h) + "</h2>" + body + "</section>";
const table = (header, body, empty = "Chưa có dữ liệu.") =>
  body.length
    ? '<div class="scroll"><table><thead><tr>' +
      header.map((v) => "<th>" + esc(v) + "</th>").join("") +
      "</tr></thead><tbody>" +
      body
        .map(
          (r) => "<tr>" + r.map((v) => "<td>" + v + "</td>").join("") + "</tr>",
        )
        .join("") +
      "</tbody></table></div>"
    : '<p class="empty">' + esc(empty) + "</p>";
function toast(s) {
  $("toast").textContent = s;
  $("toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 3900);
}
function busy(button, yes) {
  if (button) button.disabled = yes;
}
async function raw(path, opts = {}, retry = true) {
  let h = new Headers(opts.headers || {}),
    token = sessionStorage.getItem("access");
  if (token && !h.has("Authorization"))
    h.set("Authorization", "Bearer " + token);
  let res = await fetch(path, { ...opts, headers: h });
  if (
    res.status === 401 &&
    retry &&
    sessionStorage.getItem("refresh") &&
    !path.includes("/refresh") &&
    !path.includes("/login")
  ) {
    if (!refreshing)
      refreshing = (async () => {
        let rr = await fetch("/api/refresh", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + sessionStorage.getItem("refresh"),
          },
        });
        if (!rr.ok) {
          signout();
          throw new Error("Phiên đăng nhập đã hết hạn.");
        }
        tokens(await rr.json());
      })().finally(() => (refreshing = null));
    await refreshing;
    return raw(path, opts, false);
  }
  if (!res.ok) {
    let err;
    try {
      err = (await res.json()).error;
    } catch {}
    throw new Error(err || "Yêu cầu thất bại (" + res.status + ").");
  }
  return res;
}
function url(path) {
  return (
    path +
    (path.includes("?") ? "&" : "?") +
    "unit=" +
    encodeURIComponent(S.unit)
  );
}
async function api(path, method = "GET", body) {
  let opts = { method };
  if (body !== undefined) {
    opts.body = JSON.stringify(body);
    opts.headers = { "Content-Type": "application/json" };
  }
  let r = await raw(url(path), opts);
  let text = await r.text();
  return text ? JSON.parse(text) : {};
}
function tokens(t) {
  sessionStorage.setItem("access", t.access);
  sessionStorage.setItem("refresh", t.refresh);
}
async function captcha() {
  try {
    let c = await (await fetch("/api/captcha")).json();
    cid = c.id;
    $("captcha").src = c.image;
  } catch {
    $("loginerror").textContent = "Chưa kết nối được máy chủ.";
  }
}
function signout() {
  sessionStorage.removeItem("access");
  sessionStorage.removeItem("refresh");
  S.user = null;
  S.dirty = false;
  S.epoch++;
  $("app").hidden = true;
  $("auth").hidden = false;
  $("modal").close();
  captcha();
}
$("renew").onclick = captcha;
$("logout").onclick = async () => {
  try {
    await api("/api/logout", "POST");
  } finally {
    signout();
  }
};
$("loginform").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target,
    b = el("button.primary", f);
  busy(b, true);
  try {
    tokens(
      await api("/api/login", "POST", {
        Login: f.login.value,
        Password: f.password.value,
        ID: cid,
        Answer: f.answer.value,
      }),
    );
    f.reset();
    $("loginerror").textContent = "";
    await boot();
  } catch (err) {
    $("loginerror").textContent = err.message;
    f.answer.value = "";
    captcha();
  } finally {
    busy(b, false);
  }
};
function modal(title, html, fn, caption = "Lưu") {
  $("dt").textContent = title;
  $("df").innerHTML = html;
  $("de").textContent = "";
  modalSave = fn;
  $("confirm").textContent = caption;
  $("confirm").hidden = !fn;
  if (!$("modal").open) $("modal").showModal();
}
$("dialogform").onsubmit = async (e) => {
  e.preventDefault();
  if (!modalSave) return;
  busy($("confirm"), true);
  try {
    let result = await modalSave(new FormData(e.target));
    if (result !== false) $("modal").close();
  } catch (err) {
    $("de").textContent = err.message;
  } finally {
    busy($("confirm"), false);
  }
};
$("cancel").onclick = $("close").onclick = () => $("modal").close();
$("modal").onclose = () => {
  blobUrls.forEach(URL.revokeObjectURL);
  blobUrls = [];
};
$("hamb").onclick = () => document.body.classList.toggle("drawer");
async function boot() {
  S.user = await api("/api/me");
  S.unit = S.user.Unit;
  S.units = await api("/api/units");
  let prev = sessionStorage.getItem("unit");
  if (S.units.some((u) => u.id === prev)) S.unit = prev;
  $("unit").innerHTML = options(
    S.units.map((z) => [z.id, z.name]),
    S.unit,
  );
  $("userlabel").textContent = S.user.Login + " · " + status(S.user.Role);
  $("app").hidden = false;
  $("auth").hidden = true;
  await render();
}
$("unit").onchange = async () => {
  if (S.dirty && !confirm("Rời bản nháp chưa lưu?")) {
    $("unit").value = S.unit;
    return;
  }
  S.unit = $("unit").value;
  sessionStorage.setItem("unit", S.unit);
  S.dirty = false;
  await render();
};
const allowed = () => S.user && S.user.Role !== "operator",
  boxOptions = () =>
    S.devices.filter((d) => !d.revoked).map((d) => [d.id, d.name]),
  mediaOptions = () =>
    S.media.filter((v) => v.state === "ready").map((v) => [v.id, v.name]);
const nameBox = (v) =>
    S.devices.find((d) => d.id === v)?.name || v || "Toàn đơn vị",
  nameMedia = (v) =>
    S.media.find((m) => m.id === v)?.name || v || "Nội dung chờ tích hợp";
function localVal(ms) {
  if (!ms) return "";
  const dt = new Date(ms);
  return new Date(dt - dt.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function unitLocal(ms) {
  if (!ms) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: S.config.Zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(ms));
  return parts.replace(" ", "T");
}
function unitTime(str) {
  if (!str) return 0;
  let t = Date.parse(str + "Z");
  const target = t;
  for (let i = 0; i < 3; i++) {
    const display = unitLocal(t);
    if (display === str) return t;
    t += target - Date.parse(display + "Z");
  }
  if (unitLocal(t) !== str) throw new Error("Giờ địa phương không hợp lệ.");
  return t;
}
async function render() {
  const epoch = ++S.epoch;
  if (!S.user) return;
  $("nav").innerHTML = tabs
    .filter((t) => t[0] !== "settings" || allowed())
    .map(
      ([k, i, n]) =>
        '<button class="' +
        (S.tab === k ? "on" : "") +
        '" data-act="tab" data-id="' +
        k +
        '"><span>' +
        i +
        "</span>" +
        n +
        "</button>",
    )
    .join("");
  try {
    const [devices, media, config] = await Promise.all([
      api("/api/devices"),
      api("/api/media"),
      api("/api/config"),
    ]);
    if (epoch !== S.epoch) return;
    Object.assign(S, { devices, media, config });
    const h = await views[S.tab]();
    if (epoch !== S.epoch) return;
    $("page").innerHTML = h;
    if (S.tab === "media") wireDrop();
    if (S.tab === "reports") reportFilter();
  } catch (e) {
    if (epoch === S.epoch)
      $("page").innerHTML = card(
        "Không thể tải dữ liệu",
        "<p>" + esc(e.message) + "</p>" + action("Thử lại", "reload"),
      );
  }
}
function devRows(devs, manage) {
  return table(
    [
      "Thiết bị",
      "Kết nối",
      "Nội dung Box báo",
      "Lịch giao / đang chạy",
      "Liên lạc cuối",
      ...(manage ? [""] : []),
    ],
    devs.map((d) => [
      esc(d.name) + "<br><small>" + esc(d.meta?.IP || "") + "</small>",
      pill(
        d.revoked ? "Đã thu hồi" : d.online ? "Online" : "Offline",
        d.revoked ? "" : d.online ? "good" : "warn",
      ),
      esc(d.status?.Playing || "—") +
        "<br><small>" +
        esc(d.status?.Error || status(d.status?.State)) +
        "</small>",
      esc(d.assigned) + " / " + esc(d.status?.Active || 0),
      esc(stamp(d.seen)),
      ...(manage ? [action("Chi tiết", "box", d.id)] : []),
    ]),
    "Chưa có Box. Mở Player trên Android rồi dùng mã 6 số để ghép thiết bị.",
  );
}
const views = {
  overview: async () => {
    let [inc, plans] = await Promise.all([
      api("/api/incidents"),
      api("/api/plans"),
    ]);
    let ds = S.devices.filter((d) => !d.revoked),
      on = ds.filter((d) => d.online).length,
      used = S.media.reduce((n, m) => n + m.bytes, 0);
    return (
      heading("Tổng quan", S.units.find((x) => x.id === S.unit)?.name || "") +
      '<div class="cards">' +
      [
        ["Đang kết nối", on, "thiết bị Online"],
        ["Mất kết nối", ds.length - on, "thiết bị Offline"],
        ["Kho nội dung", size(used), S.media.length + " tệp media"],
      ]
        .map(
          ([t, n, x]) =>
            '<div class="stat"><small>' +
            esc(t) +
            "</small><strong>" +
            esc(n) +
            "</strong><small>" +
            esc(x) +
            "</small></div>",
        )
        .join("") +
      "</div>" +
      card("Trạng thái thiết bị", devRows(ds, false)) +
      '<div class="grid2">' +
      card(
        "Lịch đã phát hành",
        "<strong>" +
          esc(plans.live?.Slots?.length || 0) +
          ' khung giờ</strong><div class="statebar"><i style="width:' +
          Math.round(ds.length ? (on / ds.length) * 100 : 0) +
          '%"></i></div><p class="note">' +
          on +
          " trên " +
          ds.length +
          " thiết bị đang kết nối.</p>" +
          action("Xem lịch phát", "tab", "plans"),
      ) +
      card(
        "Sự cố đang mở",
        table(
          ["Thiết bị", "Sự cố"],
          inc
            .filter((i) => !i.closed)
            .map((i) => [esc(i.name), pill(status(i.cause), "warn")]),
          "Chưa ghi nhận sự cố.",
        ),
      ) +
      "</div>"
    );
  },
  devices: async () => {
    const pending = allowed() ? (await api("/api/pair/pending")).count : 0;
    return (
      heading(
        "Thiết bị",
        "Đối chiếu lịch đã giao với nội dung thực tế do Box báo về.",
        allowed() ? action("Ghép thiết bị", "pair", "", "primary") : "",
      ) +
      (pending
        ? card(
            "Đang chờ ghép",
            "<p>" +
              pending +
              " Box đang hiển thị mã. Đối chiếu mã 6 số tại điểm lắp để ghép đúng thiết bị.</p>",
          )
        : "") +
      card("Các Box tại đơn vị", devRows(S.devices, true))
    );
  },
  media: async () =>
    heading("Kho nội dung", "Chỉ những tệp sẵn sàng mới có thể đưa vào lịch.") +
    '<section class="drop" id="drop"><b>Kéo thả video hoặc ảnh vào đây</b><p><input id="files" type="file" multiple accept=".mp4,.avi,.mov,.gif,.png,.jpg,.jpeg"></p><div class="progress" id="progress"></div></section>' +
    card(
      "Nội dung của đơn vị",
      table(
        [
          "Tên nội dung",
          "Trạng thái",
          "Dung lượng",
          "Thời lượng",
          "Chiến dịch",
          "",
        ],
        S.media.map((v) => [
          esc(v.name),
          pill(
            status(v.state),
            v.state === "ready" ? "good" : v.state === "error" ? "bad" : "warn",
          ) +
            "<br><small>" +
            esc(v.error) +
            "</small>",
          size(v.bytes),
          v.kind === "image"
            ? "Ảnh tĩnh"
            : v.seconds
              ? Math.round(v.seconds) + " giây"
              : "—",
          esc(v.tag || "—"),
          (v.state === "ready" ? action("Xem", "viewMedia", v.id) : "") +
            action("Sửa", "editMedia", v.id),
        ]),
      ),
    ),
  plans: async () => {
    S.plan = await api("/api/plans");
    return plansView();
  },
  notices: async () => {
    let ns = await api("/api/notices");
    return (
      heading(
        "Thông báo",
        "Phát nội dung ưu tiên đến một thời điểm xác định.",
        action("Tạo thông báo", "notice", "", "primary"),
      ) +
      card(
        "Trạng thái theo thiết bị",
        table(
          ["Nội dung", "Thiết bị", "Kết thúc", "Trạng thái", ""],
          ns.map((v) => [
            esc(v.title),
            esc(v.device),
            stamp(v.until_ms),
            pill(
              v.status === "ended"
                ? "Đã kết thúc"
                : v.until_ms <= Date.now()
                  ? "Hết hạn"
                  : v.cancelled
                    ? "Đã hủy · chờ Box xác nhận"
                    : status(v.status),
            ),
            v.until_ms > Date.now() && !v.cancelled
              ? action("Hủy sớm", "cancelNotice", v.id)
              : "",
          ]),
        ),
      )
    );
  },
  reports: async () =>
    heading(
      "Báo cáo lượt phát",
      "Dữ liệu do Android Player ghi nhận và gửi bù khi có mạng.",
    ) +
    card(
      "Lọc lượt phát",
      '<form id="filters" class="filters">' +
        select("Thiết bị", "box", [["", "Tất cả"], ...boxOptions()]) +
        select("Media", "media", [["", "Tất cả"], ...mediaOptions()]) +
        field("Chiến dịch", "campaign") +
        field("Từ ngày", "from", "", "date") +
        field("Đến ngày", "until", "", "date") +
        "<button>Lọc</button>" +
        action("Xuất CSV", "export") +
        '</form><div id="results"></div>',
    ),
  settings: async () => settingsView(),
};
const acts = {
  async tab(k) {
    if (S.dirty && S.tab !== k && !confirm("Rời bản nháp chưa lưu?")) return;
    S.dirty = false;
    S.tab = k;
    document.body.classList.remove("drawer");
    await render();
  },
  reload: render,
  async pair() {
    let inspect = "";
    modal(
      "Ghép thiết bị",
      field(
        "Mã 6 số trên màn hình",
        "Code",
        "",
        "text",
        'required maxlength="6" pattern="[0-9]{6}" inputmode="numeric"',
      ) +
        action("Đối chiếu thông tin", "inspect") +
        '<div id="pairinfo" class="pairinfo"></div>' +
        field("Tên hiển thị tại đơn vị", "Name"),
      async (f) => {
        if (f.get("Code") !== inspect)
          throw new Error("Hãy đối chiếu thông tin của mã này trước khi ghép.");
        await api("/api/pair/claim", "POST", Object.fromEntries(f));
        await render();
        toast("Đã ghép thiết bị.");
      },
      "Xác nhận ghép",
    );
    acts.inspect = async () => {
      const code = el("[name=Code]", $("df")).value;
      const m = await api("/api/pair/inspect", "POST", { Code: code });
      inspect = code;
      $("pairinfo").textContent = [
        m.Name,
        m.IP,
        "Android SDK " + m.SDK,
        m.Size,
      ].join(" · ");
      el("[name=Name]", $("df")).value = m.Name;
    };
  },
  box(id) {
    const d = S.devices.find((x) => x.id === id);
    modal(
      d.name,
      "<p>" +
        esc(
          [d.meta.Name, d.meta.IP, d.meta.Size, "SDK " + d.meta.SDK].join(
            " · ",
          ),
        ) +
        "</p>" +
        table(
          ["Thông tin", "Giá trị"],
          [
            ["Dung lượng trống", size(d.status.Free || 0)],
            [
              "Bản đã giao / đã nhận / đang chạy",
              [d.assigned, d.status.Received || 0, d.status.Active || 0].join(
                " / ",
              ),
            ],
            ["Trạng thái", esc(status(d.status.State))],
            ["Lỗi gần nhất", esc(d.status.Error || "—")],
            ["Có liên lạc lúc", esc(stamp(d.seen))],
          ],
        ) +
        (allowed() && !d.revoked
          ? action("Thu hồi thiết bị", "revoke", id, "danger")
          : ""),
      null,
    );
  },
  async revoke(id) {
    if (!confirm("Thu hồi Box này? Khi nối lại, Box phải ghép lại.")) return;
    await api("/api/devices/" + id + "/revoke", "POST");
    $("modal").close();
    await render();
  },
  async viewMedia(id) {
    const m = S.media.find((x) => x.id === id);
    const res = await raw(url("/api/media/" + id + "/play"));
    const src = URL.createObjectURL(await res.blob());
    modal(
      m.name,
      m.kind === "image"
        ? '<img class="preview" alt="Ảnh phát" src="' + src + '">'
        : '<video class="preview" controls src="' + src + '"></video>',
      null,
    );
    blobUrls.push(src);
  },
  editMedia(id) {
    const m = S.media.find((x) => x.id === id);
    modal(
      "Thuộc tính nội dung",
      field("Chiến dịch / thẻ", "Tag", m.tag) +
        field(
          "Bắt đầu · " + S.config.Zone,
          "From",
          unitLocal(m.valid_from),
          "datetime-local",
        ) +
        field(
          "Hết hạn · " + S.config.Zone,
          "Until",
          unitLocal(m.valid_until),
          "datetime-local",
        ) +
        '<label><span><input type="checkbox" name="Archive"> Lưu trữ media khỏi kho đang dùng</span></label>',
      async (f) => {
        await api("/api/media/" + id, "PUT", {
          Tag: f.get("Tag"),
          From: unitTime(f.get("From")),
          Until: unitTime(f.get("Until")),
          Archive: f.has("Archive"),
        });
        await render();
      },
    );
  },
  notice() {
    modal(
      "Phát thông báo tức thời",
      select("Thiết bị", "Box", boxOptions()) +
        select("Nội dung", "Media", mediaOptions()) +
        field(
          "Kết thúc · " + S.config.Zone,
          "Until",
          unitLocal(Date.now() + 15 * 60000),
          "datetime-local",
          "required",
        ),
      async (f) => {
        await api("/api/notices", "POST", {
          Box: f.get("Box"),
          Media: f.get("Media"),
          Until: unitTime(f.get("Until")),
        });
        await render();
      },
      "Gửi thông báo",
    );
  },
  async cancelNotice(id) {
    if (!confirm("Hủy thông báo đang gửi?")) return;
    await api("/api/notices/" + id, "DELETE");
    await render();
  },
};
function wireDrop() {
  let d = $("drop");
  d.ondragover = (e) => {
    e.preventDefault();
    d.classList.add("over");
  };
  d.ondragleave = () => d.classList.remove("over");
  d.ondrop = (e) => {
    e.preventDefault();
    d.classList.remove("over");
    uploadFiles(e.dataTransfer.files);
  };
  $("files").onchange = (e) => uploadFiles(e.target.files);
}
async function uploadFiles(files) {
  if (!files.length) return;
  let list = $("progress"),
    unit = S.unit;
  const jobs = [...files].map(
    (file) =>
      new Promise((resolve) => {
        const line = document.createElement("div");
        list.append(line);
        const xhr = new XMLHttpRequest();
        xhr.open(
          "POST",
          url("/api/media?name=" + encodeURIComponent(file.name)),
        );
        xhr.setRequestHeader(
          "Authorization",
          "Bearer " + sessionStorage.getItem("access"),
        );
        xhr.upload.onprogress = (e) =>
          (line.textContent =
            file.name +
            " · " +
            (e.lengthComputable
              ? Math.round((e.loaded / e.total) * 100) + "%"
              : "Đang tải"));
        xhr.onload = () => {
          line.textContent =
            file.name +
            " · " +
            (xhr.status < 300
              ? "Đã nhận"
              : JSON.parse(xhr.responseText || "{}").error || "Lỗi tải");
          resolve(xhr.status < 300);
        };
        xhr.onerror = () => {
          line.textContent = file.name + " · Lỗi mạng";
          resolve(false);
        };
        xhr.send(file);
      }),
  );
  const ok = await Promise.all(jobs);
  if (ok.every(Boolean) && S.unit === unit && S.tab === "media") {
    await render();
    toast("Đã nhận " + jobs.length + " tệp. Đang xử lý.");
  } else toast("Kiểm tra kết quả của từng tệp.");
}
function reportFilter() {
  const f = $("filters");
  async function load() {
    try {
      let data = await api("/api/events?" + reportParams());
      $("results").innerHTML =
        "<p><b>" +
        data.filter((x) => x.outcome === "complete").length +
        " lượt hoàn tất</b> trong " +
        data.length +
        " bản ghi.</p>" +
        table(
          ["Box", "Nội dung", "Bắt đầu", "Đã phát", "Kết quả", "Đồng bộ"],
          data.map((v) => [
            esc(v.box),
            esc(v.title),
            stamp(v.started),
            Math.round(v.played / 1000) + " s",
            esc(status(v.outcome)),
            stamp(v.synced),
          ]),
        );
    } catch (e) {
      toast(e.message);
    }
  }
  f.onsubmit = (e) => {
    e.preventDefault();
    load();
  };
  load();
}
function reportParams() {
  let v = new FormData($("filters")),
    p = new URLSearchParams();
  for (let [k, x] of v) {
    if (!x) continue;
    p.set(
      k,
      k === "from"
        ? unitTime(x + "T00:00")
        : k === "until"
          ? unitTime(x + "T23:59") + 59999
          : x,
    );
  }
  return p;
}
acts.export = async () => {
  let r = await raw(url("/api/events?csv=1&" + reportParams()));
  let src = URL.createObjectURL(await r.blob());
  let a = document.createElement("a");
  a.href = src;
  a.download = "luot-phat.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(src), 1000);
};
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
function plansView() {
  let d = S.plan,
    b = d.body;
  b.Lists ??= [];
  b.Slots ??= [];
  const ctl = action("Xem lại và phát hành", "review", "", "primary");
  return (
    heading(
      "Lịch phát",
      "Bản nháp " +
        d.rev +
        " · " +
        (S.dirty
          ? "Có thay đổi chưa lưu"
          : d.approved
            ? "Đã duyệt"
            : d.reason
              ? "Trả lại · " + d.reason
              : "Đang biên tập"),
      action("Lưu bản nháp", "saveDraft") + ctl,
    ) +
    card(
      "Playlist",
      action("Thêm playlist", "playlist") +
        table(
          ["Tên playlist", "Thứ tự nội dung", ""],
          b.Lists.map((l) => [
            esc(l.Name),
            l.Items.map((i) => esc(nameMedia(i.Media))).join(" → "),
            action("Sửa", "playlist", l.ID) + action("Gỡ", "delList", l.ID),
          ]),
          "Chưa có playlist. Thêm nội dung sẵn sàng từ kho để bắt đầu.",
        ),
    ) +
    card(
      "Khung giờ theo " + S.config.Zone,
      action("Thêm khung giờ", "slot") +
        action("Xem trước theo Box", "preview") +
        table(
          ["Khung giờ", "Thiết bị", "Thời gian", "Thứ", "Ưu tiên", ""],
          b.Slots.map((s) => [
            esc(s.Name),
            esc(nameBox(s.Box)),
            esc(s.Start + " – " + s.End) +
              (s.Start > s.End ? " (+1 ngày)" : ""),
            s.Days.map((x) => (x === 7 ? "CN" : "T" + (x + 1))).join(", "),
            esc(s.Priority),
            action("Sửa", "slot", s.ID) + action("Gỡ", "delSlot", s.ID),
          ]),
        ),
    ) +
    card(
      "Nội dung mặc định",
      "<p>" +
        esc(nameMedia(b.Fallback)) +
        "</p>" +
        (allowed() ? action("Chọn nội dung mặc định", "fallback") : ""),
    )
  );
}
function dirty() {
  S.dirty = true;
  $("page").innerHTML = plansView();
}
function lineHTML(it = { Media: "", Seconds: 10 }) {
  return (
    '<div class="entry" draggable="true"><span aria-label="Kéo để đổi thứ tự">⠿</span><select aria-label="Nội dung">' +
    options(mediaOptions(), it.Media) +
    '</select><input type="number" min="1" max="86400" aria-label="Số giây cho ảnh" value="' +
    esc(it.Seconds) +
    '" required>' +
    action("↑", "up") +
    action("↓", "down") +
    action("×", "remLine") +
    "</div>"
  );
}
acts.playlist = (id) => {
  let l = S.plan.body.Lists.find((x) => x.ID === id) || {
    ID: newId(),
    Name: "",
    Items: [],
  };
  modal(
    "Biên tập playlist",
    field("Tên playlist", "Name", l.Name, "text", "required") +
      '<p class="note">Kéo từng dòng hoặc dùng ↑ ↓. Số giây áp dụng cho ảnh tĩnh.</p><div id="lines">' +
      (l.Items.length ? l.Items : [{ Seconds: 10 }]).map(lineHTML).join("") +
      "</div>" +
      action("Thêm nội dung", "addLine"),
    async (f) => {
      const items = all(".entry", $("lines")).map((row) => ({
        Media: el("select", row).value,
        Seconds: Number(el("input", row).value),
      }));
      if (!items.length || items.some((x) => !x.Media))
        throw new Error("Chọn ít nhất một media sẵn sàng.");
      let updated = { ID: l.ID, Name: f.get("Name").trim(), Items: items };
      const index = S.plan.body.Lists.findIndex((x) => x.ID === l.ID);
      if (index < 0) S.plan.body.Lists.push(updated);
      else S.plan.body.Lists[index] = updated;
      dirty();
    },
  );
  let dragged;
  $("lines").ondragstart = (e) => (dragged = e.target.closest(".entry"));
  $("lines").ondragover = (e) => e.preventDefault();
  $("lines").ondrop = (e) => {
    e.preventDefault();
    let hit = e.target.closest(".entry");
    if (dragged && hit && dragged !== hit)
      $("lines").insertBefore(dragged, hit);
  };
};
acts.addLine = () => $("lines").insertAdjacentHTML("beforeend", lineHTML());
acts.remLine = (_, b) => b.closest(".entry").remove();
acts.up = (_, b) => {
  let row = b.closest(".entry"),
    prev = row.previousElementSibling;
  if (prev) prev.before(row);
};
acts.down = (_, b) => {
  let row = b.closest(".entry"),
    next = row.nextElementSibling;
  if (next) next.after(row);
};
acts.delList = (id) => {
  if (S.plan.body.Slots.some((s) => s.List === id))
    throw new Error("Gỡ khung giờ dùng playlist này trước.");
  if (confirm("Gỡ playlist khỏi bản nháp?")) {
    S.plan.body.Lists = S.plan.body.Lists.filter((x) => x.ID !== id);
    dirty();
  }
};
acts.slot = (id) => {
  let b = S.plan.body,
    s = b.Slots.find((x) => x.ID === id) || {
      ID: newId(),
      Name: "",
      Start: "08:00",
      End: "17:00",
      Days: [1, 2, 3, 4, 5, 6, 7],
      Priority: 0,
    };
  modal(
    "Khung giờ phát",
    field("Tên lịch", "Name", s.Name, "text", "required") +
      select(
        "Playlist",
        "List",
        b.Lists.map((l) => [l.ID, l.Name]),
        s.List,
      ) +
      select(
        "Phạm vi",
        "Box",
        [...(allowed() ? [["", "Toàn đơn vị"]] : []), ...boxOptions()],
        s.Box,
      ) +
      '<div class="formgrid">' +
      field("Giờ bắt đầu", "Start", s.Start, "time", "required") +
      field("Giờ kết thúc", "End", s.End, "time", "required") +
      field("Từ ngày", "First", s.First, "date") +
      field("Đến hết ngày", "Last", s.Last, "date") +
      '</div><div class="dayset">' +
      [1, 2, 3, 4, 5, 6, 7]
        .map(
          (d) =>
            '<label><input type="checkbox" name="day" value="' +
            d +
            '" ' +
            (s.Days.includes(d) ? "checked" : "") +
            ">" +
            (d === 7 ? "CN" : "T" + (d + 1)) +
            "</label>",
        )
        .join("") +
      "</div>" +
      field("Mức ưu tiên", "Priority", s.Priority, "number", "required"),
    async (f) => {
      const n = {
        ID: s.ID,
        Name: f.get("Name").trim(),
        List: f.get("List"),
        Box: f.get("Box"),
        Start: f.get("Start"),
        End: f.get("End"),
        First: f.get("First"),
        Last: f.get("Last"),
        Priority: Number(f.get("Priority")),
        Days: f.getAll("day").map(Number),
      };
      if (!n.List || !n.Days.length || n.Start === n.End)
        throw new Error("Kiểm tra playlist, thứ và khung giờ.");
      let i = b.Slots.findIndex((x) => x.ID === s.ID);
      if (i < 0) b.Slots.push(n);
      else b.Slots[i] = n;
      dirty();
    },
  );
};
acts.delSlot = (id) => {
  if (confirm("Gỡ khung giờ khỏi bản nháp?")) {
    S.plan.body.Slots = S.plan.body.Slots.filter((s) => s.ID !== id);
    dirty();
  }
};
acts.fallback = () =>
  modal(
    "Nội dung mặc định",
    select(
      "Khi trống lịch",
      "media",
      [["", "Nội dung chờ tích hợp"], ...mediaOptions()],
      S.plan.body.Fallback,
    ),
    async (f) => {
      S.plan.body.Fallback = f.get("media");
      dirty();
    },
  );
acts.saveDraft = async () => {
  await api("/api/plans/save", "POST", { Rev: S.plan.rev, Body: S.plan.body });
  S.dirty = false;
  await render();
  toast("Đã lưu bản nháp.");
};
function differences(a, b) {
  const out = [];
  for (let prop of ["Slots", "Lists"]) {
    let left = a?.[prop] || [],
      right = b[prop] || [];
    let type = prop === "Lists" ? "Playlist" : "Lịch";
    for (let x of right) {
      let old = left.find((y) => y.ID === x.ID);
      if (!old || JSON.stringify(old) !== JSON.stringify(x)) {
        let oldItems = (old?.Items || [])
            .map((y) => nameMedia(y.Media))
            .join(" → "),
          newItems = (x.Items || []).map((y) => nameMedia(y.Media)).join(" → ");
        out.push([
          old ? "Sửa" : "Thêm",
          type + " · " + x.Name,
          prop === "Lists"
            ? oldItems + " → " + newItems
            : (old ? old.Start + "–" + old.End + " → " : "") +
              x.Start +
              "–" +
              x.End +
              " · " +
              nameBox(x.Box),
        ]);
      }
    }
    for (let x of left)
      if (!right.some((y) => y.ID === x.ID))
        out.push(["Gỡ", type + " · " + x.Name, ""]);
  }
  if ((a?.Fallback || "") !== (b.Fallback || ""))
    out.push(["Sửa", "Nội dung mặc định", nameMedia(b.Fallback)]);
  return out.map((row) => row.map(esc));
}
acts.review = async () => {
  if (S.dirty)
    throw new Error("Lưu bản nháp để kiểm tra xung đột trước khi duyệt.");
  const p = S.plan,
    dev = S.devices.filter((d) => !d.revoked);
  let preview = await api("/api/preflight");
  modal(
    "Xem lại bản nháp " + p.rev,
    table(
      ["Thay đổi", "Đối tượng", "Chi tiết"],
      differences(p.live, p.body),
      "Chưa có thay đổi nội dung so với bản đã phát hành.",
    ) +
      "<p><b>Box sẽ nhận phiên bản</b><br>" +
      esc(dev.map((d) => d.name).join(", ") || "Chưa ghép Box") +
      "</p>" +
      (preview.warnings?.length
        ? '<p class="error">' + esc(preview.warnings.join(" · ")) + "</p>"
        : "") +
      "<p>" +
      esc(
        S.config.Review
          ? "Đơn vị yêu cầu người duyệt độc lập."
          : "Đơn vị cho phép xuất bản sau bước xem lại.",
      ) +
      "</p>" +
      (allowed() && S.config.Review
        ? action("Duyệt bản này", "approve") + action("Trả lại", "reject")
        : "") +
      (p.reason ? "<p>" + esc(p.reason) + "</p>" : ""),
    allowed()
      ? async () => {
          await api("/api/plans/publish", "POST", { Rev: p.rev });
          await render();
          toast("Đã phát hành lịch.");
        }
      : null,
    "Phát hành",
  );
};
acts.approve = async () => {
  await api("/api/plans/approve", "POST", { Rev: S.plan.rev });
  $("modal").close();
  await render();
  toast("Đã duyệt đúng phiên bản.");
};
acts.reject = () =>
  modal(
    "Trả lại bản nháp",
    field("Lý do", "reason", "", "text", "required"),
    async (f) => {
      await api("/api/plans/reject", "POST", {
        Rev: S.plan.rev,
        Reason: f.get("reason"),
      });
      await render();
    },
    "Trả lại",
  );
acts.preview = () =>
  modal(
    "Xem trước lịch đã phát hành",
    select("Chọn Box", "box", boxOptions()) +
      field(
        "Thời điểm · " + S.config.Zone,
        "at",
        unitLocal(Date.now()),
        "datetime-local",
        "required",
      ) +
      '<div class="pairinfo" id="previewinfo"></div>',
    async (f) => {
      let m = await api(
        "/api/preview?box=" +
          encodeURIComponent(f.get("box")) +
          "&at=" +
          encodeURIComponent(new Date(unitTime(f.get("at"))).toISOString()),
      );
      $("previewinfo").textContent =
        "Phiên bản " +
        m.version +
        " · " +
        (m.slot
          ? m.slot.Name + " · " + m.slot.Start + " – " + m.slot.End
          : nameMedia(m.fallback));
      return false;
    },
    "Tra lịch",
  );
async function settingsView() {
  const [users, audit] = await Promise.all([
    api("/api/users"),
    api("/api/audit"),
  ]);
  S.users = users;
  let c = S.config,
    ss = Math.min(1, 250 / c.Width, 115 / c.Height);
  const unitName = (id) => S.units.find((z) => z.id === id)?.name || "—";
  const treeLevel = (z) => {
    let d = 0;
    while (z?.parent && d < S.units.length) {
      z = S.units.find((u) => u.id === z.parent);
      d++;
    }
    return d;
  };
  return (
    heading("Quản trị", "Cấu hình theo đơn vị và phân quyền vận hành.") +
    '<div class="grid2">' +
    card(
      "Đầu ra LED",
      '<div class="screenmap"><div style="width:' +
        Math.round(c.Width * ss) +
        "px;height:" +
        Math.round(c.Height * ss) +
        'px"><i style="left:' +
        (c.X / c.Width) * 100 +
        "%;top:" +
        (c.Y / c.Height) * 100 +
        "%;width:" +
        (c.W / c.Width) * 100 +
        "%;height:" +
        (c.H / c.Height) * 100 +
        '%"></i></div></div><p>' +
        c.Width +
        " × " +
        c.Height +
        " px · " +
        esc(c.Fit) +
        " · " +
        c.Bitrate +
        " kbps</p>" +
        action("Sửa cấu hình", "config"),
    ) +
    card(
      "Chính sách vận hành",
      "<p>" +
        esc(c.Zone) +
        "</p><p>Duyệt độc lập · " +
        (c.Review ? "Bật" : "Tắt") +
        "</p><p>Khung tải · " +
        esc(c.From ? c.From + "–" + c.To : "Cả ngày") +
        "</p>" +
        action("Chỉnh chính sách", "config"),
    ) +
    "</div>" +
    card(
      "Tài khoản",
      action("Tạo tài khoản", "user") +
        table(
          ["Đăng nhập", "Vai trò", "Trạng thái", ""],
          users.map((u) => [
            esc(u.login),
            esc(status(u.role)),
            u.disabled ? "Đã khóa" : "Hoạt động",
            action("Sửa", "user", u.id),
          ]),
        ),
    ) +
    card(
      "Cây đơn vị",
      (S.user.Role === "super" ? action("Thêm đơn vị", "unitEdit") : "") +
        table(
          ["Đơn vị", "Đơn vị cha", ""],
          [...S.units]
            .sort((a, b) => treeLevel(a) - treeLevel(b))
            .map((u) => [
              esc("　".repeat(treeLevel(u)) + u.name),
              esc(unitName(u.parent)),
              S.user.Role === "super" ? action("Sửa", "unitEdit", u.id) : "",
            ]),
        ),
    ) +
    card(
      "Nhật ký quản trị",
      table(
        ["Thời gian", "Tài khoản", "Thao tác", "Đối tượng"],
        audit.map((a) => [
          stamp(a.created),
          esc(a.actor),
          esc(a.action),
          esc(a.object),
        ]),
      ),
    )
  );
}
acts.config = () => {
  let c = S.config;
  const numbers = [
    ["Width", "Rộng đầu ra"],
    ["Height", "Cao đầu ra"],
    ["X", "Vị trí X"],
    ["Y", "Vị trí Y"],
    ["W", "Rộng vùng LED"],
    ["H", "Cao vùng LED"],
    ["Bitrate", "Bitrate mã hóa (kbps)"],
    ["BoxKbps", "Trần mỗi Box (kbps)"],
    ["SiteKbps", "Trần cả đơn vị (kbps)"],
    ["EmailDelay", "Chờ gửi email (giây)"],
  ];
  modal(
    "Cấu hình đơn vị",
    field("Múi giờ IANA", "Zone", c.Zone, "text", "required") +
      select(
        "Khớp hình",
        "Fit",
        [
          ["contain", "Giữ tỷ lệ, thêm viền"],
          ["cover", "Cắt giữa, lấp đầy"],
          ["stretch", "Kéo giãn"],
        ],
        c.Fit,
      ) +
      '<div class="formgrid">' +
      numbers
        .map(([k, n]) => field(n, k, c[k], "number", 'required min="0"'))
        .join("") +
      field("Bắt đầu tải", "From", c.From, "time") +
      field("Kết thúc tải", "To", c.To, "time") +
      "</div>" +
      field("Email người phụ trách", "Email", c.Email, "email") +
      '<label><span><input name="Review" type="checkbox" ' +
      (c.Review ? "checked" : "") +
      '> Bắt buộc duyệt độc lập</span></label><p class="note">Trần 0 cho phép tải theo tốc độ đường truyền. Cấu hình đầu ra áp dụng cho tệp tải lên sau khi lưu.</p>',
    async (f) => {
      let n = Object.fromEntries(f);
      for (let [k] of numbers) n[k] = Number(n[k]);
      n.Review = f.has("Review");
      await api("/api/config", "PUT", n);
      await render();
    },
  );
};
acts.unitEdit = (id) => {
  let u = S.units.find((v) => v.id === id) || {};
  modal(
    "Đơn vị",
    field("Tên đơn vị", "Name", u.name, "text", "required") +
      select(
        "Đơn vị cha",
        "Parent",
        [
          ["", "Không có"],
          ...S.units.filter((v) => v.id !== id).map((v) => [v.id, v.name]),
        ],
        u.parent,
      ) +
      (id && id !== "main"
        ? action("Xóa đơn vị trống", "delUnit", id, "danger")
        : ""),
    async (f) => {
      await api("/api/units", "POST", { ...Object.fromEntries(f), ID: id });
      await boot();
    },
  );
};
acts.delUnit = async (id) => {
  if (!confirm("Xóa đơn vị trống này?")) return;
  await api("/api/units/" + id, "DELETE");
  $("modal").close();
  await boot();
};
acts.user = (id) => {
  let u = S.users.find((x) => x.id === id) || {
    role: "operator",
    units: [],
    boxes: [],
  };
  let roles = [
    ["operator", "Vận hành"],
    ["admin", "Quản trị đơn vị"],
  ];
  if (S.user.Role === "super") roles.push(["super", "Super Admin"]);
  modal(
    "Tài khoản vận hành",
    field("Tên đăng nhập", "Login", u.login, "text", "required") +
      field(
        id ? "Mật khẩu mới (bỏ trống để giữ)" : "Mật khẩu từ 12 ký tự",
        "Password",
        "",
        "password",
        id ? 'minlength="12"' : 'minlength="12" required',
      ) +
      select("Vai trò", "Role", roles, u.role) +
      '<label>Đơn vị con được cấp<select name="Units" multiple>' +
      S.units
        .filter((z) => z.id !== S.unit)
        .map(
          (z) =>
            '<option value="' +
            esc(z.id) +
            '" ' +
            ((u.units || []).includes(z.id) ? "selected" : "") +
            ">" +
            esc(z.name) +
            "</option>",
        )
        .join("") +
      '</select></label><label>Box phân công cho người vận hành<select name="Boxes" multiple>' +
      boxOptions()
        .map(
          ([k, n]) =>
            '<option value="' +
            esc(k) +
            '" ' +
            ((u.boxes || []).includes(k) ? "selected" : "") +
            ">" +
            esc(n) +
            "</option>",
        )
        .join("") +
      '</select></label><label><span><input type="checkbox" name="Disabled" ' +
      (u.disabled ? "checked" : "") +
      "> Khóa tài khoản</span></label>",
    async (f) => {
      await api("/api/users", "POST", {
        ...Object.fromEntries(f),
        ID: id,
        Units: f.getAll("Units"),
        Boxes: f.getAll("Boxes"),
        Disabled: f.has("Disabled"),
      });
      await render();
    },
  );
};
document.addEventListener("click", async (e) => {
  let b = e.target.closest("button[data-act]");
  if (!b) return;
  try {
    await acts[b.dataset.act](b.dataset.id, b);
  } catch (err) {
    if ($("modal").open) $("de").textContent = err.message;
    else toast(err.message);
  }
});
window.addEventListener("beforeunload", (e) => {
  if (S.dirty) e.preventDefault();
});
let polling = false;
setInterval(async () => {
  if (
    polling ||
    !S.user ||
    $("modal").open ||
    document.hidden ||
    !["overview", "devices", "notices", "media"].includes(S.tab)
  )
    return;
  if (
    S.tab === "media" &&
    (!S.media.some((x) => ["queued", "processing"].includes(x.state)) ||
      $("progress")?.childElementCount)
  )
    return;
  polling = true;
  try {
    await render();
  } finally {
    polling = false;
  }
}, 3500);
if (sessionStorage.getItem("access")) boot().catch(() => signout());
else captcha();
