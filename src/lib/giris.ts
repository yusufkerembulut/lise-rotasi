/** Giriş ekranının bu oturumda görülüp görülmediği (sessionStorage anahtarı). */
export const GIRIS_ANAHTARI = "lgs_giris_goruldu";

/** İlk boyamadan önce <head> içinde çalışır: giriş görüldüyse hiç gösterme (yanıp sönmesin). */
export const GIRIS_BETIGI = `try{if(sessionStorage.getItem("${GIRIS_ANAHTARI}"))document.documentElement.dataset.giris="gizli"}catch(e){}`;
