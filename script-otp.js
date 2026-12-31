// N/Y FASHION - INTEGRASI SUPABASE
// Publishable key aman digunakan di frontend. Jangan pernah memasukkan service_role key.
const SUPABASE_URL = "https://mgrfkgyqlkxppcikpirz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_wyyCto2AX8EsVwmDdEqOEg_Y6uv0Zhc";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const BUCKET_FOTO = "product-images";

let pengguna = null;
let profil = null;
let daftarProduk = [];
let keranjang = JSON.parse(localStorage.getItem("nyf_keranjang") || "[]");
let modeDaftar = false;
let menungguOtpPendaftaran = false;
let emailPendaftaranOTP = "";
let bannerAktif = 0;
let waktuBanner = null;
let kategoriAktif = "";

const el = (id) => document.getElementById(id);
const rupiah = (angka) => new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", maximumFractionDigits: 0
}).format(Number(angka || 0));

function beriPesan(teks, target = "notifikasi", error = false) {
  const node = el(target);
  if (!node) return;
  node.textContent = teks;
  node.classList.toggle("error", error);
  if (target === "notifikasi") {
    node.classList.add("tampil");
    setTimeout(() => node.classList.remove("tampil"), 3500);
  }
}

function simpanKeranjang() {
  localStorage.setItem("nyf_keranjang", JSON.stringify(keranjang));
  perbaruiTombolKeranjang();
}

function perbaruiTombolKeranjang() {
  const jumlah = keranjang.reduce((total, item) => total + item.quantity, 0);
  el("tombol-keranjang").textContent = `Keranjang (${jumlah})`;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

async function muatProduk() {
  const wadah = el("daftar-produk");
  wadah.innerHTML = '<p class="pesan-produk">Memuat produk...</p>';
  const { data, error } = await db.from("products")
    .select("id,name,description,category,price,stock,weight_grams,size,image_url,is_active")
    .eq("is_active", true).order("created_at", { ascending: false });

  if (error) {
    wadah.innerHTML = '<p class="pesan-produk">Produk belum dapat dimuat. Periksa koneksi database dan kebijakan RLS.</p>';
    console.error(error);
    return;
  }
  daftarProduk = data || [];
  tampilkanProduk();
}

function tampilkanProduk() {
  const wadah = el("daftar-produk");
  const cari = (el("cari-produk").value || "").toLowerCase().trim();
  const kategori = kategoriAktif || el("filter-kategori").value;
  const hasil = daftarProduk.filter(p =>
    (!kategori || p.category === kategori) &&
    (!cari || p.name.toLowerCase().includes(cari) || (p.description || "").toLowerCase().includes(cari))
  );

  if (!hasil.length) {
    wadah.innerHTML = '<p class="pesan-produk">Belum ada produk yang cocok. Produk dapat ditambahkan melalui dashboard administrator.</p>';
    return;
  }

  wadah.innerHTML = hasil.map(p => `
    <article class="kartu-produk">
      <img src="${escapeHTML(p.image_url || "https://placehold.co/600x500?text=N%2FY+Fashion")}" alt="${escapeHTML(p.name)}" loading="lazy">
      <div class="info-produk">
        <p class="kategori-produk">${escapeHTML(p.category)}</p>
        <h3>${escapeHTML(p.name)}</h3>
        <p class="harga-produk">${rupiah(p.price)}</p>
        <p class="stok-produk">${Number(p.stock) > 0 ? `Stok: ${Number(p.stock)}` : "Stok habis"}</p>
        <button class="tombol-beli" data-tambah="${p.id}" ${Number(p.stock) <= 0 ? "disabled" : ""}>Tambah ke Keranjang</button>
      </div>
    </article>`).join("");

  wadah.querySelectorAll("[data-tambah]").forEach(btn => {
    btn.addEventListener("click", () => tambahKeranjang(btn.dataset.tambah));
  });
}

function tambahKeranjang(id) {
  const produk = daftarProduk.find(p => p.id === id);
  if (!produk || Number(produk.stock) < 1) return beriPesan("Produk sedang tidak tersedia.");
  const ada = keranjang.find(item => item.product_id === id);
  if (ada) {
    if (ada.quantity >= Number(produk.stock)) return beriPesan("Jumlah melebihi stok tersedia.", "notifikasi", true);
    ada.quantity += 1;
  } else {
    keranjang.push({ product_id: id, quantity: 1 });
  }
  simpanKeranjang();
  beriPesan(`${produk.name} ditambahkan ke keranjang.`);
}

function renderKeranjang() {
  const wadah = el("isi-keranjang");
  if (!keranjang.length) {
    wadah.innerHTML = '<p>Keranjang masih kosong.</p>';
    el("total-keranjang").textContent = "";
    return;
  }
  let total = 0;
  wadah.innerHTML = keranjang.map(item => {
    const p = daftarProduk.find(x => x.id === item.product_id);
    if (!p) return "";
    total += Number(p.price) * item.quantity;
    return `<div class="baris-keranjang">
      <div><strong>${escapeHTML(p.name)}</strong><small>${rupiah(p.price)} × ${item.quantity}</small></div>
      <div class="kontrol-jumlah">
        <button type="button" data-kurang="${p.id}" aria-label="Kurangi">−</button>
        <span>${item.quantity}</span>
        <button type="button" data-tambahjumlah="${p.id}" aria-label="Tambah">+</button>
        <button type="button" class="hapus-item" data-hapus="${p.id}">Hapus</button>
      </div></div>`;
  }).join("");
  el("total-keranjang").textContent = `Perkiraan total: ${rupiah(total)} (total final dihitung ulang oleh database)`;
  wadah.querySelectorAll("[data-kurang]").forEach(b => b.onclick = () => ubahJumlah(b.dataset.kurang, -1));
  wadah.querySelectorAll("[data-tambahjumlah]").forEach(b => b.onclick = () => ubahJumlah(b.dataset.tambahjumlah, 1));
  wadah.querySelectorAll("[data-hapus]").forEach(b => b.onclick = () => {
    keranjang = keranjang.filter(x => x.product_id !== b.dataset.hapus);
    simpanKeranjang(); renderKeranjang();
  });
}

function ubahJumlah(id, delta) {
  const item = keranjang.find(x => x.product_id === id);
  const produk = daftarProduk.find(x => x.id === id);
  if (!item || !produk) return;
  item.quantity += delta;
  if (item.quantity <= 0) keranjang = keranjang.filter(x => x.product_id !== id);
  if (item && item.quantity > Number(produk.stock)) {
    item.quantity = Number(produk.stock);
    beriPesan("Jumlah tidak boleh melebihi stok tersedia.", "notifikasi", true);
  }
  simpanKeranjang(); renderKeranjang();
}

async function muatSesi() {
  const { data: { session } } = await db.auth.getSession();
  pengguna = session?.user || null;
  await perbaruiStatusAkun();
}

async function perbaruiStatusAkun() {
  profil = null;
  if (pengguna) {
    const { data, error } = await db.from("profiles")
      .select("id,full_name,role").eq("id", pengguna.id).maybeSingle();
    if (!error) profil = data;
  }
  el("status-akun").textContent = pengguna ? (profil?.full_name || pengguna.email) : "Belum masuk";
  el("tombol-masuk").classList.toggle("hidden", !!pengguna);
  el("tombol-keluar").classList.toggle("hidden", !pengguna);
  let aksesAdminDiizinkan = profil?.role === "admin";
  if (aksesAdminDiizinkan) {
    const { data: faktor, error: errorFaktor } = await db.auth.mfa.listFactors();
    if (!errorFaktor && (faktor?.totp || []).some(f => f.status === "verified")) {
      const { data: tingkat, error: errorTingkat } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
      aksesAdminDiizinkan = !errorTingkat && tingkat?.currentLevel === "aal2";
    }
  }
  el("panel-admin").classList.toggle("hidden", !aksesAdminDiizinkan);
  el("panel-riwayat").classList.toggle("hidden", !pengguna);
  el("tombol-riwayat").classList.toggle("hidden", !pengguna);
  if (!pengguna && document.body.classList.contains("mode-halaman-riwayat")) {
    tutupHalamanRiwayat();
  }
  if (aksesAdminDiizinkan) {
    const namaAdmin = el("admin-nama");
    if (namaAdmin) namaAdmin.textContent = profil?.full_name || pengguna?.email || "Administrator";
    await Promise.all([muatPesananAdmin(), muatProdukAdmin(), muatRingkasanAdmin()]);
  }
  if (pengguna) await muatRiwayat();
}

function bukaAuth() {
  modeDaftar = false;
  menungguOtpPendaftaran = false;
  emailPendaftaranOTP = "";
  perbaruiModeAuth();
  el("pesan-auth").textContent = "";
  el("auth-email").readOnly = false;
  el("dialog-auth").showModal();
}
function perbaruiModeAuth() {
  el("judul-auth").textContent = menungguOtpPendaftaran
    ? "Verifikasi Email"
    : (modeDaftar ? "Buat Akun" : "Masuk");
  el("field-nama").classList.toggle("hidden", !modeDaftar || menungguOtpPendaftaran);
  el("field-password").classList.toggle("hidden", menungguOtpPendaftaran);
  el("auth-nama").required = modeDaftar && !menungguOtpPendaftaran;
  el("auth-password").required = !menungguOtpPendaftaran;
  el("auth-email").readOnly = menungguOtpPendaftaran;
  el("submit-auth").classList.toggle("hidden", menungguOtpPendaftaran);
  el("submit-auth").textContent = modeDaftar ? "Daftar" : "Masuk";
  el("lupa-password").classList.toggle("hidden", modeDaftar || menungguOtpPendaftaran);
  el("field-otp-signup").classList.toggle("hidden", !menungguOtpPendaftaran);
  el("ganti-mode-auth").classList.toggle("hidden", menungguOtpPendaftaran);
  el("ganti-mode-auth").textContent = modeDaftar ? "Sudah punya akun? Masuk" : "Belum punya akun? Daftar";
}

async function prosesLupaPassword() {
  const email = el("auth-email").value.trim();

  if (!email) {
    beriPesan("Masukkan alamat email akun Anda.");
    el("auth-email").focus();
    return;
  }

  const tombol = el("lupa-password");
  tombol.disabled = true;

  beriPesan("Sedang mengirim kode OTP...");

  try {
    const { error } = await db.auth.resetPasswordForEmail(email);

    if (error) throw error;

    el("field-otp-recovery").classList.remove("hidden");
    el("auth-otp-recovery").value = "";

    beriPesan("Kode pemulihan telah dikirim. Periksa email Anda.");

  } catch (err) {
    beriPesan(err.message || "Gagal mengirim kode OTP.");
  } finally {
    tombol.disabled = false;
  }
}

async function verifikasiOtpRecovery() {
  const email = el("auth-email").value.trim();
  const token = el("auth-otp-recovery").value.trim();

  if (!email || !token) {
    beriPesan("Masukkan email dan kode OTP.");
    return;
  }

  const tombol = el("verifikasi-otp-recovery");
  tombol.disabled = true;

  try {
    const { error } = await db.auth.verifyOtp({
      email: email,
      token: token,
      type: "recovery"
    });

    if (error) throw error;

    el("dialog-auth").close();
    el("form-reset-password").reset();
    el("dialog-reset-password").showModal();

  } catch (err) {
    beriPesan(err.message || "Kode OTP tidak valid atau sudah kedaluwarsa.");
  } finally {
    tombol.disabled = false;
  }
}


async function prosesResetPassword(event) {
  event.preventDefault();

  const password = el("password-baru").value;
  const ulangi = el("ulangi-password-baru").value;

  const memenuhiKebijakanPassword =
    password.length >= 8 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password);

  if (!memenuhiKebijakanPassword) {
    beriPesan(
      "Password minimal 8 karakter dan harus mengandung huruf kecil, huruf besar, angka, serta simbol.",
      "pesan-reset-password",
      true
    );
    return;
  }

  if (password !== ulangi) {
    beriPesan(
      "Kedua password tidak sama.",
      "pesan-reset-password",
      true
    );
    return;
  }

  const tombol = el("submit-reset-password");
  tombol.disabled = true;

  beriPesan(
    "Sedang memperbarui password...",
    "pesan-reset-password"
  );

  try {
    const { error } = await db.auth.updateUser({
      password: password
    });

    if (error) throw error;

    el("form-reset-password").reset();
    el("dialog-reset-password").close();

    beriPesan("Password berhasil diperbarui. Silakan masuk kembali.");

  } catch (err) {
    beriPesan(
      err.message || "Password gagal diperbarui.",
      "pesan-reset-password",
      true
    );
  } finally {
    tombol.disabled = false;
  }
}

let faktorMfaBaru = null;
let tantanganMfaLogin = null;

async function bukaPengaturanMfaAdmin() {
  if (!pengguna || profil?.role !== "admin") {
    beriPesan("Hanya administrator yang dapat mengatur MFA.", "status-mfa-admin", true);
    return;
  }
  el("pesan-mfa-admin").textContent = "";
  el("qr-mfa-admin").classList.add("hidden");
  el("qr-mfa-admin").removeAttribute("src");
  el("rahasia-mfa-admin").textContent = "";
  el("kode-mfa-admin").value = "";
  el("verifikasi-mfa-admin").disabled = true;
  tantanganMfaLogin = null;
  el("mulai-daftar-mfa").classList.remove("hidden");
  el("mulai-daftar-mfa").disabled = false;
  el("mulai-daftar-mfa").textContent = "Buat Kode QR";
  el("verifikasi-mfa-admin").textContent = "Verifikasi dan Aktifkan MFA";
  el("dialog-mfa-admin").showModal();

  const { data, error } = await db.auth.mfa.listFactors();
  if (error) {
    beriPesan(error.message, "status-mfa-admin", true);
    return;
  }
  const faktorAktif = (data?.totp || []).find(f => f.status === "verified");
  if (faktorAktif) {
    beriPesan("MFA sudah aktif pada akun administrator.", "status-mfa-admin");
    el("petunjuk-mfa-admin").textContent = "Akun administrator sudah memiliki autentikator terverifikasi. Jangan daftarkan faktor baru.";
    el("mulai-daftar-mfa").disabled = true;
    el("mulai-daftar-mfa").textContent = "MFA Sudah Aktif";
  } else {
    el("petunjuk-mfa-admin").textContent = "Tekan Buat Kode QR, pindai dengan aplikasi autentikator, lalu masukkan kode 6 digit.";
  }
}

async function mulaiDaftarMfaAdmin() {
  const tombol = el("mulai-daftar-mfa");
  tombol.disabled = true;
  try {
    const { data, error } = await db.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "N/Y Fashion Admin",
      issuer: "N/Y Fashion"
    });
    if (error) throw error;
    faktorMfaBaru = data;
    el("qr-mfa-admin").src = data.totp.qr_code;
    el("qr-mfa-admin").classList.remove("hidden");
    el("rahasia-mfa-admin").textContent = "Kunci manual: " + data.totp.secret;
    el("verifikasi-mfa-admin").disabled = false;
    el("pesan-mfa-admin").textContent = "Pindai QR atau masukkan kunci manual. Setelah itu masukkan kode terbaru dari aplikasi.";
  } catch (err) {
    beriPesan(err.message || "Gagal membuat MFA.", "pesan-mfa-admin", true);
    tombol.disabled = false;
  }
}

async function verifikasiDaftarMfaAdmin() {
  const kode = el("kode-mfa-admin").value.trim();
  if (!/^[0-9]{6}$/.test(kode)) return beriPesan("Masukkan kode 6 digit.", "pesan-mfa-admin", true);
  const tombol = el("verifikasi-mfa-admin");
  tombol.disabled = true;
  try {
    if (tantanganMfaLogin?.factorId && tantanganMfaLogin?.challengeId) {
      const { error } = await db.auth.mfa.verify({
        factorId: tantanganMfaLogin.factorId,
        challengeId: tantanganMfaLogin.challengeId,
        code: kode
      });
      if (error) throw error;
      tantanganMfaLogin = null;
      el("dialog-mfa-admin").close();
      await perbaruiStatusAkun();
      beriPesan("Verifikasi dua langkah berhasil. Administrator sudah masuk.");
      return;
    }
    if (!faktorMfaBaru?.id) return beriPesan("Buat kode QR terlebih dahulu.", "pesan-mfa-admin", true);
    const { data: challenge, error: challengeError } = await db.auth.mfa.challenge({ factorId: faktorMfaBaru.id });
    if (challengeError) throw challengeError;
    const { error } = await db.auth.mfa.verify({
      factorId: faktorMfaBaru.id,
      challengeId: challenge.id,
      code: kode
    });
    if (error) throw error;
    beriPesan("MFA berhasil diaktifkan dan diverifikasi.", "status-mfa-admin");
    faktorMfaBaru = null;
    el("dialog-mfa-admin").close();
    await perbaruiStatusAkun();
    beriPesan("MFA aktif. Simpan akses ke aplikasi autentikator dengan aman.");
  } catch (err) {
    beriPesan(err.message || "Kode MFA tidak valid.", "pesan-mfa-admin", true);
    tombol.disabled = false;
  }
}

async function verifikasiOtpPendaftaran() {
  const email = emailPendaftaranOTP || el("auth-email").value.trim();
  const token = el("auth-otp-signup").value.trim();

  if (!email || !/^[0-9]{6}$/.test(token)) {
    beriPesan("Masukkan kode OTP 6 digit yang dikirim ke email Anda.", "pesan-auth", true);
    return;
  }

  const tombol = el("verifikasi-otp-signup");
  tombol.disabled = true;
  beriPesan("Sedang memverifikasi email...", "pesan-auth");

  try {
    const { data, error } = await db.auth.verifyOtp({
      email,
      token,
      type: "signup"
    });
    if (error) throw error;

    pengguna = data.user || data.session?.user || null;
    menungguOtpPendaftaran = false;
    emailPendaftaranOTP = "";
    el("auth-otp-signup").value = "";
    el("auth-email").readOnly = false;
    el("dialog-auth").close();
    await perbaruiStatusAkun();
    beriPesan("Email berhasil diverifikasi. Akun N/Y Fashion Anda sudah aktif.");
  } catch (err) {
    beriPesan(err.message || "Kode OTP tidak valid atau sudah kedaluwarsa.", "pesan-auth", true);
  } finally {
    tombol.disabled = false;
  }
}

async function kirimUlangOtpPendaftaran() {
  const email = emailPendaftaranOTP || el("auth-email").value.trim();
  if (!email) {
    beriPesan("Alamat email tidak ditemukan. Silakan ulangi pendaftaran.", "pesan-auth", true);
    return;
  }

  const tombol = el("kirim-ulang-otp-signup");
  tombol.disabled = true;
  try {
    const { error } = await db.auth.resend({
      type: "signup",
      email
    });
    if (error) throw error;
    beriPesan("Kode OTP baru telah dikirim. Periksa Gmail dan folder spam.", "pesan-auth");
  } catch (err) {
    beriPesan(err.message || "Kode OTP gagal dikirim ulang.", "pesan-auth", true);
  } finally {
    tombol.disabled = false;
  }
}

function kembaliDariOtpPendaftaran() {
  menungguOtpPendaftaran = false;
  emailPendaftaranOTP = "";
  el("auth-email").readOnly = false;
  el("auth-otp-signup").value = "";
  perbaruiModeAuth();
  beriPesan("Silakan periksa atau ubah email, lalu daftar kembali.", "pesan-auth");
}

async function prosesAuth(event) {
  event.preventDefault();
  const email = el("auth-email").value.trim();
  const password = el("auth-password").value;
  el("submit-auth").disabled = true;
  try {
    let result;
    if (modeDaftar) {
      result = await db.auth.signUp({
        email, password,
        options: { data: { full_name: el("auth-nama").value.trim() } }
      });
      if (result.error) throw result.error;

      if (!result.data.session) {
        emailPendaftaranOTP = email;
        menungguOtpPendaftaran = true;
        el("auth-otp-signup").value = "";
        perbaruiModeAuth();
        beriPesan("Kode OTP pendaftaran telah dikirim ke Gmail. Masukkan 6 digit untuk mengaktifkan akun.", "pesan-auth");
        return;
      }
    } else {
      result = await db.auth.signInWithPassword({ email, password });
    }
    if (result.error) throw result.error;
    pengguna = result.data.user;
    await perbaruiStatusAkun();
    if (!modeDaftar && profil?.role === "admin") {
      const { data: faktor, error: errorFaktor } = await db.auth.mfa.listFactors();
      if (errorFaktor) throw errorFaktor;
      const faktorAktif = (faktor?.totp || []).find(f => f.status === "verified");
      if (faktorAktif) {
        const { data: challenge, error: errorChallenge } = await db.auth.mfa.challenge({ factorId: faktorAktif.id });
        if (errorChallenge) throw errorChallenge;
        tantanganMfaLogin = { factorId: faktorAktif.id, challengeId: challenge.id };
        el("dialog-auth").close();
        el("petunjuk-mfa-admin").textContent = "Masukkan kode enam digit dari aplikasi autentikator untuk melanjutkan login administrator.";
        el("mulai-daftar-mfa").classList.add("hidden");
        el("qr-mfa-admin").classList.add("hidden");
        el("rahasia-mfa-admin").textContent = "";
        el("kode-mfa-admin").value = "";
        el("verifikasi-mfa-admin").disabled = false;
        el("verifikasi-mfa-admin").textContent = "Verifikasi dan Masuk";
        el("dialog-mfa-admin").showModal();
        return;
      }
    }
    el("dialog-auth").close();
    beriPesan(modeDaftar ? "Akun berhasil dibuat." : "Berhasil masuk.");
  } catch (err) {
    beriPesan(err.message || "Autentikasi gagal.", "pesan-auth", true);
  } finally {
    el("submit-auth").disabled = false;
  }
}

async function prosesKeluar() {
  const { error } = await db.auth.signOut();
  if (error) return beriPesan(error.message, "notifikasi", true);
  pengguna = null; profil = null;
  tutupHalamanRiwayat();
  await perbaruiStatusAkun();
  beriPesan("Kamu sudah keluar.");
}

// Tarif kurir dari Edge Function calculate-shipping.
let tarifPengiriman = [];
let tarifTerpilih = null;

function bersihkanPilihanOngkir(pesan = "") {
  tarifPengiriman = [];
  tarifTerpilih = null;
  const list = el("daftar-ongkir");
  if (list) list.innerHTML = "";
  if (el("checkout-pengiriman")) el("checkout-pengiriman").value = "";
  if (el("ringkasan-ongkir")) el("ringkasan-ongkir").textContent = "";
  if (pesan && el("pesan-ongkir")) el("pesan-ongkir").textContent = pesan;
}

function hitungSubtotalKeranjang() {
  return keranjang.reduce((total, item) => {
    const produk = daftarProduk.find(p => p.id === item.product_id);
    return total + (produk ? Number(produk.price) * Number(item.quantity) : 0);
  }, 0);
}

function pilihTarifPengiriman(index) {
  const rate = tarifPengiriman[index];
  if (!rate) return;
  tarifTerpilih = rate;
  el("checkout-pengiriman").value =
    `${rate.courier_code.toUpperCase()} ${rate.courier_service_name}`;
  const subtotal = hitungSubtotalKeranjang();
  const ongkir = Number(rate.shipping_cost);
  el("ringkasan-ongkir").textContent =
    `Kurir: ${rate.courier_code.toUpperCase()} ${rate.courier_service_name} | Ongkir: ${rupiah(ongkir)} | Subtotal barang: ${rupiah(subtotal)} | Perkiraan total: ${rupiah(subtotal + ongkir)}.`;
  renderDaftarOngkir();
}

function renderDaftarOngkir() {
  const box = el("daftar-ongkir");
  if (!box) return;
  if (!tarifPengiriman.length) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = tarifPengiriman.map((rate, index) => `
    <label class="baris-keranjang" style="display:flex;align-items:center;gap:10px;padding:12px;border:1px solid #ddd;border-radius:10px;margin:8px 0;">
      <input type="radio" name="pilihan-kurir" value="${index}" ${tarifTerpilih?.quote_id === rate.quote_id ? "checked" : ""}>
      <span style="flex:1">
        <strong>${escapeHTML(rate.courier_code.toUpperCase())} · ${escapeHTML(rate.courier_service_name)}</strong><br>
        <small>${rate.etd ? `Estimasi: ${escapeHTML(rate.etd)}` : "Estimasi mengikuti layanan kurir"}</small>
      </span>
      <strong>${rupiah(rate.shipping_cost)}</strong>
    </label>
  `).join("");
  box.querySelectorAll('input[name="pilihan-kurir"]').forEach(input => {
    input.addEventListener("change", () => pilihTarifPengiriman(Number(input.value)));
  });
}

async function cekOngkirBiteship() {
  if (!pengguna) return beriPesan("Silakan login terlebih dahulu.", "pesan-ongkir", true);
  if (!keranjang.length) return beriPesan("Keranjang masih kosong.", "pesan-ongkir", true);
  const postalCode = el("checkout-kodepos").value.trim();
  if (!/^[0-9]{5}$/.test(postalCode)) {
    return beriPesan("Pilih desa/kelurahan yang memiliki kode pos terlebih dahulu.", "pesan-ongkir", true);
  }

  const button = el("btn-cari-ongkir");
  button.disabled = true;
  bersihkanPilihanOngkir("Sedang meminta tarif JNE, J&T, dan SiCepat...");
  try {
    const { data, error } = await db.functions.invoke("calculate-shipping", {
      body: {
        destination_postal_code: postalCode,
        items: keranjang.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity
        }))
      }
    });
    if (error) throw new Error(data?.error || error.message || "Gagal meminta tarif pengiriman.");
    if (!data?.success) throw new Error(data?.error || "Biteship tidak mengembalikan tarif.");
    tarifPengiriman = Array.isArray(data.rates) ? data.rates : [];
    if (!tarifPengiriman.length) {
      beriPesan(data.message || "Belum ada layanan kurir untuk tujuan ini.", "pesan-ongkir", true);
      return;
    }
    beriPesan(`${tarifPengiriman.length} pilihan layanan kurir ditemukan. Pilih salah satu.`, "pesan-ongkir");
    renderDaftarOngkir();
  } catch (err) {
    console.error("Cek ongkir error:", err);
    beriPesan(err.message || "Tarif pengiriman gagal dimuat.", "pesan-ongkir", true);
  } finally {
    button.disabled = false;
  }
}

// Data alamat bertingkat dari Edge Function alamat-indonesia.
const cacheAlamat = {
  provinsi: null,
  kabupaten: new Map(),
  kecamatan: new Map(),
  kelurahan: new Map()
};

function isiPilihanAlamat(id, data, placeholder) {
  const select = el(id);
  select.innerHTML = "";
  const awal = document.createElement("option");
  awal.value = "";
  awal.textContent = placeholder;
  select.appendChild(awal);

  (data || []).forEach(item => {
    const option = document.createElement("option");
    option.value = String(item.id);
    option.textContent = item.name || item.alt_name || String(item.id);
    option.dataset.nama = item.name || item.alt_name || "";
    if (item.postal_code) option.dataset.postalCode = String(item.postal_code);
    select.appendChild(option);
  });
  select.disabled = false;
}

async function ambilWilayahAlamat(action, parameter = {}) {
  const { data, error } = await db.functions.invoke("alamat-indonesia", {
    body: { action, page: 1, per_page: 100, ...parameter }
  });
  if (error) {
    const detail = data?.error || error.message;
    throw new Error(detail || "Data wilayah gagal dimuat.");
  }
  if (!data?.success || !Array.isArray(data.data)) {
    throw new Error(data?.error || "Respons data wilayah tidak valid.");
  }
  return data.data;
}

function resetPilihanAlamat(id, placeholder) {
  const select = el(id);
  select.innerHTML = `<option value="">${placeholder}</option>`;
  select.disabled = true;
}

async function muatProvinsiAlamat() {
  if (!pengguna) {
    resetPilihanAlamat("alamat-provinsi", "Login untuk memuat provinsi");
    return;
  }
  if (cacheAlamat.provinsi) {
    isiPilihanAlamat("alamat-provinsi", cacheAlamat.provinsi, "Pilih provinsi");
    return;
  }

  el("alamat-provinsi").disabled = true;
  beriPesan("Memuat daftar provinsi...", "pesan-alamat");
  try {
    cacheAlamat.provinsi = await ambilWilayahAlamat("provinsi");
    isiPilihanAlamat("alamat-provinsi", cacheAlamat.provinsi, "Pilih provinsi");
    beriPesan("Daftar provinsi berhasil dimuat.", "pesan-alamat");
  } catch (err) {
    resetPilihanAlamat("alamat-provinsi", "Gagal memuat provinsi");
    beriPesan(err.message || "Provinsi gagal dimuat.", "pesan-alamat", true);
  }
}

async function pilihProvinsiAlamat() {
  const id = el("alamat-provinsi").value;
  resetPilihanAlamat("alamat-kabupaten", "Memuat kabupaten/kota...");
  resetPilihanAlamat("alamat-kecamatan", "Pilih kabupaten/kota terlebih dahulu");
  resetPilihanAlamat("alamat-kelurahan", "Pilih kecamatan terlebih dahulu");
  el("checkout-kodepos").value = "";
  if (!id) {
    resetPilihanAlamat("alamat-kabupaten", "Pilih provinsi terlebih dahulu");
    return;
  }

  try {
    let data = cacheAlamat.kabupaten.get(id);
    if (!data) {
      data = await ambilWilayahAlamat("kabupaten", { provinsi_id: id });
      cacheAlamat.kabupaten.set(id, data);
    }
    isiPilihanAlamat("alamat-kabupaten", data, "Pilih kabupaten/kota");
  } catch (err) {
    resetPilihanAlamat("alamat-kabupaten", "Gagal memuat kabupaten/kota");
    beriPesan(err.message, "pesan-alamat", true);
  }
}

async function pilihKabupatenAlamat() {
  const id = el("alamat-kabupaten").value;
  resetPilihanAlamat("alamat-kecamatan", "Memuat kecamatan...");
  resetPilihanAlamat("alamat-kelurahan", "Pilih kecamatan terlebih dahulu");
  el("checkout-kodepos").value = "";
  if (!id) {
    resetPilihanAlamat("alamat-kecamatan", "Pilih kabupaten/kota terlebih dahulu");
    return;
  }

  try {
    let data = cacheAlamat.kecamatan.get(id);
    if (!data) {
      data = await ambilWilayahAlamat("kecamatan", { kabupaten_id: id });
      cacheAlamat.kecamatan.set(id, data);
    }
    isiPilihanAlamat("alamat-kecamatan", data, "Pilih kecamatan");
  } catch (err) {
    resetPilihanAlamat("alamat-kecamatan", "Gagal memuat kecamatan");
    beriPesan(err.message, "pesan-alamat", true);
  }
}

async function pilihKecamatanAlamat() {
  const id = el("alamat-kecamatan").value;
  resetPilihanAlamat("alamat-kelurahan", "Memuat desa/kelurahan...");
  el("checkout-kodepos").value = "";
  if (!id) {
    resetPilihanAlamat("alamat-kelurahan", "Pilih kecamatan terlebih dahulu");
    return;
  }

  try {
    let data = cacheAlamat.kelurahan.get(id);
    if (!data) {
      data = await ambilWilayahAlamat("kelurahan", { kecamatan_id: id });
      cacheAlamat.kelurahan.set(id, data);
    }
    isiPilihanAlamat("alamat-kelurahan", data, "Pilih desa/kelurahan");
  } catch (err) {
    resetPilihanAlamat("alamat-kelurahan", "Gagal memuat desa/kelurahan");
    beriPesan(err.message, "pesan-alamat", true);
  }
}

function pilihKelurahanAlamat() {
  const select = el("alamat-kelurahan");
  const option = select.options[select.selectedIndex];
  el("checkout-kodepos").value = option?.dataset.postalCode || "";
  if (!el("checkout-kodepos").value) {
    beriPesan("Kode pos belum tersedia untuk wilayah ini. Pilih desa/kelurahan lain atau periksa data wilayah.", "pesan-alamat", true);
  } else {
    beriPesan("Kode pos berhasil diisi.", "pesan-alamat");
  }
}

function susunAlamatLengkap() {
  const namaTerpilih = id => {
    const select = el(id);
    return select.options[select.selectedIndex]?.textContent?.trim() || "";
  };
  const bagian = [
    el("checkout-alamat-detail").value.trim(),
    namaTerpilih("alamat-kelurahan"),
    namaTerpilih("alamat-kecamatan"),
    namaTerpilih("alamat-kabupaten"),
    namaTerpilih("alamat-provinsi"),
    "Kode Pos " + el("checkout-kodepos").value.trim()
  ];
  return bagian.filter(Boolean).join(", ");
}

async function prosesCheckout(event) {
  event.preventDefault();
  if (!pengguna) {
    el("dialog-keranjang").close();
    bukaAuth();
    return beriPesan("Masuk terlebih dahulu untuk membuat pesanan.");
  }
  if (!keranjang.length) return beriPesan("Keranjang masih kosong.", "pesan-checkout", true);
  if (
    !el("alamat-provinsi").value ||
    !el("alamat-kabupaten").value ||
    !el("alamat-kecamatan").value ||
    !el("alamat-kelurahan").value ||
    !/^[0-9]{5}$/.test(el("checkout-kodepos").value.trim()) ||
    !el("checkout-alamat-detail").value.trim()
  ) {
    return beriPesan("Lengkapi provinsi, kabupaten/kota, kecamatan, desa/kelurahan, kode pos, dan detail alamat.", "pesan-checkout", true);
  }
  if (!tarifTerpilih?.quote_id) {
    return beriPesan("Pilih layanan kurir dan cek ongkir terlebih dahulu.", "pesan-checkout", true);
  }

  const tombol = el("form-checkout").querySelector('button[type="submit"]');
  const metodePembayaran = el("checkout-metode-pembayaran").value;
  tombol.disabled = true;
  beriPesan("Sedang membuat pesanan...", "pesan-checkout");

  try {
    const dataPembeli = {
      customer_name: el("checkout-nama").value.trim(),
      customer_phone: el("checkout-telepon").value.trim(),
      customer_address: susunAlamatLengkap(),
      shipping_method: el("checkout-pengiriman").value.trim(),
      shipping_quote_id: tarifTerpilih.quote_id
    };

    if (!dataPembeli.customer_name || !dataPembeli.customer_phone) {
      throw new Error("Nama dan nomor telepon wajib diisi.");
    }

    if (metodePembayaran === "midtrans") {
      const { data, error } = await db.functions.invoke("create-midtrans-payment", {
        body: {
          items: keranjang.map(item => ({
            product_id: item.product_id,
            quantity: Number(item.quantity)
          })),
          ...dataPembeli
        }
      });

      if (error) {
        throw new Error(data?.error || error.message || "Gagal menghubungkan pembayaran Midtrans.");
      }
      if (!data?.success || !data?.redirect_url) {
        throw new Error(data?.error || "Tautan pembayaran Midtrans tidak diterima.");
      }

      keranjang = [];
      simpanKeranjang();
      el("form-checkout").reset();
      bersihkanPilihanOngkir();
      el("dialog-keranjang").close();
      window.location.href = data.redirect_url;
      return;
    }

    // Simpan pesanan WhatsApp di database sebelum membuka aplikasi WhatsApp.
    const { data: orderId, error: orderError } = await db.rpc("create_order_with_shipping", {
      p_items: keranjang.map(item => ({
        product_id: item.product_id,
        quantity: Number(item.quantity)
      })),
      p_customer_name: dataPembeli.customer_name,
      p_customer_phone: dataPembeli.customer_phone,
      p_customer_address: dataPembeli.customer_address,
      p_shipping_method: dataPembeli.shipping_method,
      p_shipping_quote_id: dataPembeli.shipping_quote_id,
      p_payment_method: "whatsapp",
      p_provider_order_id: null
    });
    if (orderError || !orderId) {
      throw new Error(orderError?.message || "Pesanan WhatsApp gagal disimpan.");
    }

    const { data: savedOrder, error: savedOrderError } = await db
      .from("orders")
      .select("id,total,shipping_cost,courier_code,courier_service,order_items(product_name,price,quantity,subtotal)")
      .eq("id", orderId)
      .single();
    if (savedOrderError || !savedOrder) {
      throw new Error("Pesanan sudah tersimpan, tetapi rincian pesanan belum dapat dibaca. Hubungi admin sebelum membuat pesanan ulang.");
    }

    const subtotal = Number(savedOrder.total) - Number(savedOrder.shipping_cost || 0);
    const detailProduk = (savedOrder.order_items || []).map(item =>
      `- ${item.product_name} x${item.quantity}: ${rupiah(item.subtotal)}`
    ).join("\n");
    const pesanWA = [
      "Halo N/Y Fashion, saya ingin konfirmasi pesanan.",
      `Nomor pesanan: ${savedOrder.id}`,
      `Nama: ${dataPembeli.customer_name}`,
      `Telepon: ${dataPembeli.customer_phone}`,
      `Alamat: ${dataPembeli.customer_address}`,
      "Produk:",
      detailProduk,
      `Subtotal: ${rupiah(subtotal)}`,
      `Kurir: ${savedOrder.courier_code || ""} ${savedOrder.courier_service || dataPembeli.shipping_method}`,
      `Ongkir: ${rupiah(savedOrder.shipping_cost)}`,
      `TOTAL: ${rupiah(savedOrder.total)}`,
      "Metode pembayaran: Konfirmasi melalui WhatsApp."
    ].join("\n");

    keranjang = [];
    simpanKeranjang();
    el("form-checkout").reset();
    bersihkanPilihanOngkir();
    el("dialog-keranjang").close();
    await muatProduk();
    await muatRiwayat();
    await perbaruiStatusAkun();
    window.location.href = `https://wa.me/6282170570611?text=${encodeURIComponent(pesanWA)}`;
  } catch (err) {
    console.error("Checkout error:", err);
    beriPesan(err.message || "Checkout gagal.", "pesan-checkout", true);
  } finally {
    tombol.disabled = false;
  }
}

const namaStatusKurir = {
  confirmed: "Permintaan pengiriman diterima",
  allocated: "Kurir telah ditugaskan",
  picking_up: "Kurir sedang menuju lokasi penjemputan",
  picked: "Paket sudah diambil kurir",
  dropping_off: "Paket sedang diantar ke tujuan",
  in_transit: "Paket sedang dalam perjalanan",
  delivered: "Paket sudah diterima",
  rejected: "Pengiriman ditolak",
  cancelled: "Pengiriman dibatalkan",
  returned: "Paket dikembalikan kepada pengirim",
  lost: "Paket dilaporkan hilang"
};

// Terjemahan status dan catatan perjalanan yang dikirim oleh Biteship/kurir.
const terjemahanRiwayatKurir = {
  "Courier order is confirmed. jnt has been notified to pick up.": "Pesanan pengiriman telah dikonfirmasi. J&T sudah diberi tahu untuk menjemput paket.",
  "Courier is allocated and ready to pick up": "Kurir telah ditugaskan dan siap menjemput paket.",
  "Courier is on the way to pick up location": "Kurir sedang menuju lokasi penjemputan.",
  "Item has been picked by courier": "Paket sudah diambil oleh kurir.",
  "Item is in transit": "Paket sedang dalam perjalanan.",
  "Item is delivered": "Paket sudah diterima oleh penerima.",
  "Order is delivered": "Pesanan sudah diterima.",
  "Order is cancelled": "Pesanan dibatalkan.",
  "Order is rejected": "Pesanan pengiriman ditolak."
};

function teksStatusKurir(status) {
  const nilai = String(status || "").trim();
  if (!nilai) return "Belum ada status";
  const kunci = nilai.toLowerCase();
  if (namaStatusKurir[kunci]) return namaStatusKurir[kunci];
  if (terjemahanRiwayatKurir[nilai]) return terjemahanRiwayatKurir[nilai];
  return nilai.replace(/_/g, " ");
}

function teksRiwayatKurir(catatan) {
  const nilai = String(catatan || "").trim();
  if (!nilai) return "Pembaruan pengiriman";
  if (terjemahanRiwayatKurir[nilai]) return terjemahanRiwayatKurir[nilai];
  // Terjemahkan variasi kalimat Inggris yang umum dikirim penyedia kurir.
  if (/courier order is confirmed/i.test(nilai)) return "Pesanan pengiriman telah dikonfirmasi. Kurir sudah diberi tahu untuk menjemput paket.";
  if (/courier is allocated/i.test(nilai)) return "Kurir telah ditugaskan dan siap menjemput paket.";
  if (/courier is on the way to pick up/i.test(nilai)) return "Kurir sedang menuju lokasi penjemputan.";
  if (/item has been picked by courier/i.test(nilai)) return "Paket sudah diambil oleh kurir.";
  if (/in transit/i.test(nilai)) return "Paket sedang dalam perjalanan.";
  if (/delivered/i.test(nilai)) return "Paket sudah diterima.";
  if (/cancelled|canceled/i.test(nilai)) return "Pengiriman dibatalkan.";
  return nilai;
}

async function muatRiwayat() {
  if (!pengguna) return;
  const wadah = el("daftar-riwayat");
  wadah.textContent = "Memuat riwayat pesanan...";
  const { data, error } = await db.from("orders")
    .select("id,created_at,total,status,courier_code,courier_service,tracking_id,waybill_id,tracking_status,tracking_url,order_items(product_name,price,quantity,subtotal)")
    .order("created_at", { ascending: false });
  if (error) {
    wadah.textContent = "Riwayat pesanan belum dapat dimuat. Silakan coba lagi.";
    console.error(error); return;
  }
  if (!data?.length) {
    wadah.textContent = "Belum ada pesanan.";
    return;
  }
  const namaStatus = {
    pending: "Menunggu konfirmasi", confirmed: "Dikonfirmasi",
    processing: "Sedang diproses", shipped: "Dalam pengiriman",
    completed: "Selesai", cancelled: "Dibatalkan"
  };
  wadah.innerHTML = data.map(o => {
    const statusKurir = String(o.tracking_status || "").toLowerCase();
    const statusTampilan = namaStatusKurir[statusKurir] || namaStatus[o.status] || o.status || "Diproses";
    return `
    <article class="pesanan-card" data-pesanan-card="${escapeHTML(o.id)}">
      <strong>Pesanan #${escapeHTML(o.id.slice(0, 8).toUpperCase())}</strong>
      <span>${new Date(o.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</span>
      <span class="status-riwayat">Status pesanan: ${escapeHTML(statusTampilan)}</span>
      <strong>Total: ${rupiah(o.total)}</strong>
      <div><strong>Produk dipesan</strong>
        <ul>${(o.order_items || []).map(i => `<li>${escapeHTML(i.product_name)} × ${Number(i.quantity)} — ${rupiah(i.subtotal)}</li>`).join("")}</ul>
      </div>
      <div class="info-pelacakan">
        <strong>Informasi pengiriman</strong>
        <span>Kurir: ${escapeHTML([o.courier_code, o.courier_service].filter(Boolean).join(" ") || "Belum tersedia")}</span>
        ${o.waybill_id ? `<span>Nomor resi: <strong>${escapeHTML(o.waybill_id)}</strong></span>` : ""}
        ${o.tracking_status ? `<span>Status kurir: ${escapeHTML(namaStatusKurir[String(o.tracking_status).toLowerCase()] || o.tracking_status)}</span>` : ""}
        ${o.tracking_id ? `<button type="button" class="tombol-utama" data-lacak-pesanan="${escapeHTML(o.id)}">Lacak Pengiriman</button>` : `<small>Nomor pelacakan akan muncul setelah admin membuat pengiriman.</small>`}
        ${o.tracking_url ? `<a href="${escapeHTML(o.tracking_url)}" target="_blank" rel="noopener noreferrer">Buka halaman pelacakan kurir</a>` : ""}
        <div class="hasil-pelacakan" aria-live="polite"></div>
      </div>
    </article>`;
  }).join("");


  wadah.querySelectorAll("[data-lacak-pesanan]").forEach(button => {
    button.addEventListener("click", () => lacakPesanan(button.dataset.lacakPesanan, button));
  });
}

async function lacakPesanan(orderId, button) {
  if (!pengguna) return beriPesan("Silakan masuk untuk melacak pesanan.");
  const card = button.closest("[data-pesanan-card]");
  const hasil = card?.querySelector(".hasil-pelacakan");
  if (!hasil) return;
  button.disabled = true;
  button.textContent = "Sedang mengambil status...";
  hasil.textContent = "Menghubungkan ke Biteship...";
  try {
    const { data, error } = await db.functions.invoke("track-shipping", {
      body: { order_id: orderId }
    });
    if (error) throw new Error(data?.error || error.message || "Pelacakan gagal diproses.");
    if (!data?.success || !data?.tracking) throw new Error(data?.error || "Data pelacakan belum tersedia.");

    const tracking = data.tracking;
    const riwayat = Array.isArray(tracking.history) ? tracking.history : [];
    hasil.innerHTML = `
      <div class="status-riwayat">Status terbaru: ${escapeHTML(teksStatusKurir(tracking.status))}</div>
      ${tracking.waybill_id ? `<p>Nomor resi: <strong>${escapeHTML(tracking.waybill_id)}</strong></p>` : ""}
      ${tracking.link ? `<p><a href="${escapeHTML(tracking.link)}" target="_blank" rel="noopener noreferrer">Buka pelacakan di Biteship/kurir</a></p>` : ""}
      ${riwayat.length ? `<strong>Riwayat perjalanan</strong><ul>${riwayat.slice(0, 10).map(item => {
        const waktu = item.updated_at ? new Date(item.updated_at).toLocaleString("id-ID") : "Waktu tidak tersedia";
        const keterangan = teksRiwayatKurir(item.note || item.status);
        return `<li><strong>${escapeHTML(keterangan)}</strong><br><small>${escapeHTML(waktu)}</small></li>`;
      }).join("")}</ul>` : "<small>Belum ada riwayat perjalanan dari kurir.</small>"}
    `;
  } catch (err) {
    console.error("Lacak pengiriman error:", err);
    hasil.textContent = err.message || "Status pengiriman belum dapat diambil.";
  } finally {
    button.disabled = false;
    button.textContent = "Perbarui Pelacakan";
  }
}

function bukaHalamanRiwayat() {
  if (!pengguna) {
    bukaAuth();
    beriPesan("Masuk terlebih dahulu untuk melihat riwayat pesanan.");
    return;
  }
  document.body.classList.add("mode-halaman-riwayat");
  ["beranda", "kategori", "produk", "panel-admin", "tentang"].forEach(id => el(id)?.classList.add("hidden"));
  el("panel-riwayat").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
  muatRiwayat();
}

function tutupHalamanRiwayat() {
  document.body.classList.remove("mode-halaman-riwayat");
  ["beranda", "kategori", "produk", "tentang"].forEach(id => el(id)?.classList.remove("hidden"));
  el("panel-riwayat").classList.add("hidden");
  if (profil?.role === "admin") el("panel-admin").classList.remove("hidden");
}


async function muatRingkasanAdmin() {
  if (profil?.role !== "admin") return;
  const recent = el("ringkasan-pesanan-terbaru");
  if (recent) recent.textContent = "Memuat aktivitas pesanan...";
  const [orderCount, productCount, products, orderValues, orders] = await Promise.all([
    db.from("orders").select("id", { count: "exact", head: true }),
    db.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
    db.from("products").select("stock,is_active").eq("is_active", true),
    db.from("orders").select("total,status"),
    db.from("orders").select("id,customer_name,total,status,created_at").order("created_at", { ascending: false }).limit(8)
  ]);
  const error = orderCount.error || productCount.error || products.error || orderValues.error || orders.error;
  if (error) {
    console.error("Ringkasan admin gagal dimuat:", error);
    if (recent) recent.textContent = "Ringkasan belum dapat dimuat. Periksa koneksi database dan kebijakan RLS.";
    return;
  }
  const daftar = orders.data || [];
  const stokMenipis = (products.data || []).filter(p => Number(p.stock) <= 5).length;
  const nilaiAktif = (orderValues.data || []).reduce((total, o) => total + (o.status === "cancelled" ? 0 : Number(o.total || 0)), 0);
  el("stat-total-pesanan").textContent = Number(orderCount.count || 0).toLocaleString("id-ID");
  el("stat-total-produk").textContent = Number(productCount.count || 0).toLocaleString("id-ID");
  el("stat-stok-menipis").textContent = stokMenipis.toLocaleString("id-ID");
  el("stat-nilai-pesanan").textContent = rupiah(nilaiAktif);
  if (!recent) return;
  if (!daftar.length) {
    recent.innerHTML = '<p class="pesan-produk">Belum ada pesanan masuk.</p>';
    return;
  }
  recent.innerHTML = `<table class="ny-admin-table"><thead><tr><th>Pesanan</th><th>Pelanggan</th><th>Tanggal</th><th>Total</th><th>Status</th></tr></thead><tbody>${daftar.map(o => `
    <tr><td><strong>#${escapeHTML(String(o.id).slice(0, 8))}</strong></td><td>${escapeHTML(o.customer_name || "Pelanggan")}</td><td>${new Date(o.created_at).toLocaleDateString("id-ID")}</td><td>${rupiah(o.total)}</td><td><span class="ny-status-pill ny-status-${escapeHTML(o.status || "pending")}">${escapeHTML(o.status || "pending")}</span></td></tr>`).join("")}</tbody></table>`;
}

async function muatPesananAdmin() {
  const box = el("daftar-pesanan-admin");
  const { data, error } = await db.from("orders")
    .select("id,customer_name,customer_phone,total,status,created_at")
    .order("created_at", { ascending: false }).limit(50);
  if (error) { box.textContent = "Pesanan belum dapat dimuat."; console.error(error); return; }
  if (!data?.length) { box.textContent = "Belum ada pesanan masuk."; return; }
  box.innerHTML = data.map(o => `
    <article class="pesanan-card">
      <strong>${escapeHTML(o.customer_name)}</strong>
      <span>${escapeHTML(o.customer_phone)} · ${new Date(o.created_at).toLocaleString("id-ID")}</span>
      <strong>${rupiah(o.total)}</strong>
      <label>Status pesanan
        <select data-status-order="${o.id}">
          ${["pending","confirmed","processing","shipped","completed","cancelled"].map(s => `<option value="${s}" ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </label>
    </article>`).join("");
  box.querySelectorAll("[data-status-order]").forEach(select => {
    select.addEventListener("change", async () => {
      const { error } = await db.from("orders").update({ status: select.value, updated_at: new Date().toISOString() }).eq("id", select.dataset.statusOrder);
      if (error) { beriPesan(error.message, "notifikasi", true); return; }
      beriPesan("Status pesanan diperbarui.");
      await muatRingkasanAdmin();
    });
  });
}

function resetFormProduk() {
  el("form-produk").reset();
  el("produk-id").value = "";
  el("judul-form-produk").textContent = "Tambah Produk";
}

async function muatProdukAdmin() {
  if (profil?.role !== "admin") return;
  const box = el("daftar-produk-admin");
  if (!box) return;
  box.textContent = "Memuat produk...";
  const { data, error } = await db.from("products")
    .select("id,name,category,price,stock,weight_grams,size,description,image_url,is_active")
    .order("created_at", { ascending: false });
  if (error) {
    box.textContent = "Daftar produk belum dapat dimuat.";
    console.error(error);
    return;
  }
  tampilkanProdukAdmin(data || []);
}

function tampilkanProdukAdmin(produk) {
  const box = el("daftar-produk-admin");
  if (!box) return;
  if (!produk.length) {
    box.innerHTML = '<p class="pesan-produk">Belum ada produk di database.</p>';
    return;
  }
  box.innerHTML = produk.map(p => `
    <article class="produk-admin-card">
      <div class="produk-admin-info">
        ${p.image_url ? `<img src="${escapeHTML(p.image_url)}" alt="${escapeHTML(p.name)}">` : ""}
        <div>
          <strong>${escapeHTML(p.name)}</strong>
          <span>${escapeHTML(p.category)} · ${rupiah(p.price)} · Stok: ${Number(p.stock)} · Berat: ${Number(p.weight_grams || 0)} g</span>
          <small class="${p.is_active ? "status-aktif" : "status-nonaktif"}">${p.is_active ? "Tampil di katalog" : "Disembunyikan"}</small>
        </div>
      </div>
      <div class="tombol-baris">
        <button type="button" class="tombol-utama" data-edit-produk="${escapeHTML(p.id)}">Edit</button>
        <button type="button" class="tombol-hapus" data-hapus-produk="${escapeHTML(p.id)}">Hapus</button>
      </div>
    </article>`).join("");

  box.querySelectorAll("[data-edit-produk]").forEach(button => {
    button.addEventListener("click", () => {
      const p = produk.find(item => item.id === button.dataset.editProduk);
      if (!p) return;
      el("produk-id").value = p.id;
      el("produk-nama").value = p.name || "";
      el("produk-kategori").value = p.category || "";
      el("produk-harga").value = p.price ?? "";
      el("produk-stok").value = p.stock ?? 0;
      el("produk-berat").value = p.weight_grams ?? "";
      el("produk-ukuran").value = p.size || "";
      el("produk-deskripsi").value = p.description || "";
      el("produk-foto").value = "";
      el("judul-form-produk").textContent = "Edit Produk";
      beriPesan("Ubah data yang diperlukan. Foto lama tetap dipakai jika tidak memilih foto baru.", "pesan-admin");
      el("form-produk").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  box.querySelectorAll("[data-hapus-produk]").forEach(button => {
    button.addEventListener("click", async () => {
      const p = produk.find(item => item.id === button.dataset.hapusProduk);
      if (!p || !confirm(`Hapus produk "${p.name}" dari katalog? Tindakan ini tidak dapat dibatalkan.`)) return;
      button.disabled = true;
      // Nonaktifkan produk, jangan menghapus baris database yang mungkin
      // masih dirujuk oleh riwayat order_items.
      const { error } = await db.from("products")
        .update({ is_active: false }).eq("id", p.id);
      if (error) {
        button.disabled = false;
        beriPesan(error.message || "Produk gagal dihapus dari katalog.", "notifikasi", true);
        return;
      }
      if (el("produk-id").value === p.id) resetFormProduk();
      await muatProduk();
      await muatProdukAdmin();
      beriPesan("Produk disembunyikan dari katalog. Riwayat transaksi tetap aman.");
    });
  });
}

async function simpanProduk(event) {
  event.preventDefault();
  if (profil?.role !== "admin") return beriPesan("Akses administrator diperlukan.", "pesan-admin", true);
  const id = el("produk-id").value;
  const namaFile = el("produk-foto").files[0];
  if (namaFile) {
  const formatDiizinkan = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  const ukuranMaksimal = 5 * 1024 * 1024;

  if (!formatDiizinkan.includes(namaFile.type)) {
    return beriPesan(
      "Format gambar harus JPG, PNG, atau WebP.",
      "pesan-admin",
      true
    );
  }

  if (namaFile.size > ukuranMaksimal) {
    return beriPesan(
      "Ukuran gambar maksimal 5 MB.",
      "pesan-admin",
      true
    );
  }
  }
  const record = {
    name: el("produk-nama").value.trim(),
    category: el("produk-kategori").value,
    price: Number(el("produk-harga").value),
    stock: Number(el("produk-stok").value),
    weight_grams: Number(el("produk-berat").value),
    size: el("produk-ukuran").value.trim() || null,
    description: el("produk-deskripsi").value.trim() || null,
    is_active: true
  };
  if (!record.name || !record.category || !Number.isFinite(record.price) || record.price < 0 || !Number.isInteger(record.stock) || record.stock < 0 || !Number.isInteger(record.weight_grams) || record.weight_grams <= 0) {
    return beriPesan("Periksa nama, kategori, harga, stok, dan berat produk (harus bilangan bulat lebih dari 0 gram).", "pesan-admin", true);
  }
  const tombol = el("form-produk").querySelector('button[type="submit"]');
  tombol.disabled = true;
  try {
    if (namaFile) {
      const ekstensi = namaFile.name.split(".").pop().toLowerCase();
      const path = `${crypto.randomUUID()}.${ekstensi}`;
      const { error: uploadError } = await db.storage.from(BUCKET_FOTO).upload(path, namaFile, {
        upsert: false, contentType: namaFile.type
      });
      if (uploadError) throw uploadError;
      const { data: urlData } = db.storage.from(BUCKET_FOTO).getPublicUrl(path);
      record.image_url = urlData.publicUrl;
    }
    let result;
    if (id) result = await db.from("products").update(record).eq("id", id);
    else result = await db.from("products").insert(record);
    if (result.error) throw result.error;
    resetFormProduk();
    await muatProduk();
    await muatProdukAdmin();
    beriPesan("Produk berhasil disimpan.", "pesan-admin");
  } catch (err) {
    beriPesan(err.message || "Produk gagal disimpan.", "pesan-admin", true);
  } finally {
    tombol.disabled = false;
  }
}

async function muatBanner() {
  const semua = document.querySelectorAll(".slide-banner");
  const titik = document.querySelectorAll(".titik-banner .titik");
  if (!semua.length) return;
  semua.forEach((b, i) => b.classList.toggle("aktif", i === bannerAktif));
  titik.forEach((b, i) => b.classList.toggle("aktif", i === bannerAktif));
}
function pilihBanner(nomor) {
  bannerAktif = nomor;
  muatBanner();
  mulaiOtomatisBanner();
}
function mulaiOtomatisBanner() {
  clearInterval(waktuBanner);
  waktuBanner = setInterval(() => pilihBanner((bannerAktif + 1) % 5), 5000);
}

function pilihTabAdmin(namaTab) {
  document.querySelectorAll("[data-admin-tab]").forEach(tombol => {
    const aktif = tombol.dataset.adminTab === namaTab;
    tombol.classList.toggle("aktif", aktif);
    tombol.setAttribute("aria-selected", String(aktif));
  });
  document.querySelectorAll("[data-admin-panel]").forEach(panel => {
    panel.classList.toggle("hidden", panel.dataset.adminPanel !== namaTab);
  });
  if (namaTab === "ringkasan") muatRingkasanAdmin();
  if (namaTab === "pesanan") muatPesananAdmin();
  if (namaTab === "produk") muatProdukAdmin();
}

function pasangEvent() {
  document.querySelectorAll("[data-admin-tab]").forEach(tombol => {
    tombol.addEventListener("click", () => pilihTabAdmin(tombol.dataset.adminTab));
  });
  pilihTabAdmin("ringkasan");
  el("refresh-ringkasan")?.addEventListener("click", muatRingkasanAdmin);
  el("refresh-pesanan")?.addEventListener("click", muatPesananAdmin);
  document.querySelectorAll("[data-buka-pesanan]").forEach(b => b.addEventListener("click", () => pilihTabAdmin("pesanan")));
  el("tombol-masuk").addEventListener("click", bukaAuth);
  el("tombol-keluar").addEventListener("click", prosesKeluar);
  el("tombol-riwayat").addEventListener("click", bukaHalamanRiwayat);
  el("tombol-kembali-riwayat").addEventListener("click", tutupHalamanRiwayat);
  el("tombol-keranjang").addEventListener("click", () => {
    renderKeranjang();
    el("dialog-keranjang").showModal();
    if (pengguna) muatProvinsiAlamat();
  });
  el("form-auth").addEventListener("submit", prosesAuth);
  el("buka-mfa-admin").addEventListener("click", bukaPengaturanMfaAdmin);
  el("mulai-daftar-mfa").addEventListener("click", mulaiDaftarMfaAdmin);
  el("verifikasi-mfa-admin").addEventListener("click", verifikasiDaftarMfaAdmin);
  el("lupa-password").addEventListener("click", prosesLupaPassword);
  el("verifikasi-otp-recovery").addEventListener("click", verifikasiOtpRecovery);
  el("kirim-ulang-otp-recovery").addEventListener("click", prosesLupaPassword);
  el("verifikasi-otp-signup").addEventListener("click", verifikasiOtpPendaftaran);
  el("kirim-ulang-otp-signup").addEventListener("click", kirimUlangOtpPendaftaran);
  el("ubah-email-signup").addEventListener("click", kembaliDariOtpPendaftaran);
  el("ganti-mode-auth").addEventListener("click", () => {
    modeDaftar = !modeDaftar;
    menungguOtpPendaftaran = false;
    emailPendaftaranOTP = "";
    el("auth-email").readOnly = false;
    el("field-otp-recovery").classList.add("hidden");
    perbaruiModeAuth();
  });
  el("form-reset-password").addEventListener("submit", prosesResetPassword);
  el("form-checkout").addEventListener("submit", prosesCheckout);
  el("btn-cari-ongkir").addEventListener("click", cekOngkirBiteship);
  el("alamat-provinsi").addEventListener("change", () => { bersihkanPilihanOngkir("Alamat berubah. Periksa tarif kembali."); pilihProvinsiAlamat(); });
  el("alamat-kabupaten").addEventListener("change", () => { bersihkanPilihanOngkir("Alamat berubah. Periksa tarif kembali."); pilihKabupatenAlamat(); });
  el("alamat-kecamatan").addEventListener("change", () => { bersihkanPilihanOngkir("Alamat berubah. Periksa tarif kembali."); pilihKecamatanAlamat(); });
  el("alamat-kelurahan").addEventListener("change", () => { bersihkanPilihanOngkir("Alamat berubah. Periksa tarif kembali."); pilihKelurahanAlamat(); });
  el("form-produk").addEventListener("submit", simpanProduk);
  el("batal-edit").addEventListener("click", resetFormProduk);
  el("cari-produk").addEventListener("input", tampilkanProduk);
  el("filter-kategori").addEventListener("change", () => { kategoriAktif = ""; tampilkanProduk(); });
  document.querySelectorAll("[data-kategori]").forEach(b => b.addEventListener("click", () => {
    kategoriAktif = b.dataset.kategori;
    el("filter-kategori").value = kategoriAktif;
    tampilkanProduk();
    el("produk").scrollIntoView({ behavior: "smooth" });
  }));
  document.querySelectorAll("[data-banner]").forEach(b => b.addEventListener("click", () => pilihBanner(Number(b.dataset.banner))));
  document.querySelectorAll("[data-tutup]").forEach(b => b.addEventListener("click", () => el(b.dataset.tutup).close()));
}

document.addEventListener("DOMContentLoaded", async () => {
  pasangEvent();
  simpanKeranjang();
  mulaiOtomatisBanner();
  await muatProduk();
  await muatSesi();
  db.auth.onAuthStateChange((event, session) => {
    // Jalankan pembaruan setelah callback autentikasi selesai agar tidak
    // membuat permintaan Supabase bersarang di dalam callback ini.
    setTimeout(async () => {
      pengguna = session?.user || null;
      await perbaruiStatusAkun();

      if (event === "PASSWORD_RECOVERY") {
        el("pesan-reset-password").textContent = "";
        if (!el("dialog-reset-password").open) {
          el("dialog-reset-password").showModal();
        }
      }
    }, 0);
  });
});
