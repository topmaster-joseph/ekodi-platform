// BBQ HQ official menu photos for the BBQ 무안청계점 store page (owner-approved harvest, 2026-12-12).
// Source: bbq.co.kr product pages (images on static.bbqorder.co.kr), stored same-origin as 192px WebP
// under space/store-menu/bbqcg/ because the HQ image host does not answer outside BBQ's own web app.
// Keys are this store's menu names; values are the HQ product id (file name). A size variant
// (생맥주 300cc) or brand-generic item (소주) uses the closest HQ photo of the same product.
export const BBQ_PHOTO_VERIFIED_AT = '2026-12-12';
export const BBQ_STORE_MENU_PHOTOS = Object.freeze({
  "크런치 순살크래커": '3010', // HQ: 크런치 순살크래커
  "바사칸 윙": '3110', // HQ: 바사칸 윙
  "황금올리브치킨": '3003', // HQ: 황금올리브치킨™
  "황금올리브치킨 핫윙": '30218', // HQ: 황금올리브치킨™핫윙(VAP)
  "자메이카소떡만나(자소만)": '3025', // HQ: 자메이카 소떡만나치킨
  "황금올리브치킨 블랙페퍼": '3022', // HQ: 황금올리브치킨™블랙페퍼
  "황양반(황금올리브+양념 반반)": '3105', // HQ: [황.양.반] 황올 반+양념 반
  "맵소디": '30243', // HQ: 맵소디
  "황금올리브치킨 양념": '3108', // HQ: 황금올리브치킨™양념
  "땡쇼크": '30214', // HQ: 땡쇼크
  "매운양념": '3029', // HQ: 황금올리브치킨™매운양념
  "뿜치킹": '30352', // HQ: 뿜치킹
  "스모크치킨": '3035', // HQ: 스모크치킨(5조각)
  "자메이카 통다리": '3033', // HQ: 자메이카 통다리구이
  "롱김말이(1개)": '30362', // HQ: 롱김말이(1개)
  "소떡(뿜치킹맛)": '3073', // HQ: BBQ 소떡
  "BBQ 소떡(땡쇼크맛)": '3073', // HQ: BBQ 소떡
  "BBQ 소떡(매운양념맛)": '3073', // HQ: BBQ 소떡
  "BBQ 소떡(양념맛)": '3073', // HQ: BBQ 소떡
  "BBQ 감자튀김": '3065', // HQ: BBQ 감자튀김
  "뿜치킹 감자튀김": '30367', // HQ: 뿜치킹 감자튀김
  "롱김말이(3개)": '30363', // HQ: 롱김말이(3개)
  "뿜치킹 BBQ볼": '30374', // HQ: 뿜치킹 BBQ볼(5개)
  "통새우 멘보샤(5개)": '3072', // HQ: 통새우 멘보샤(5개)
  "BBQ 모둠볼(6개)": '3067', // HQ: BBQ 모둠볼(6개)
  "BBQ 떡볶이": '30249', // HQ: BBQ 떡볶이
  "BBQ 고추킹(2개)": '30347', // HQ: BBQ 고추킹(2개)
  "BBQ 모둠볼(10개)": '3068', // HQ: BBQ 모둠볼(10개)
  "모둠감자튀김": '3078', // HQ: 모둠감자튀김
  "뿜치킹 모둠감자튀김": '30368', // HQ: 뿜치킹 모둠감자튀김
  "콜라 245ml": '3086', // HQ: 콜라245ml
  "스파클링 레몬보이 500ml": '3085', // HQ: 스파클링 레몬보이500ml
  "새로": '3103', // HQ: 소주
  "생맥주 300cc": '3101', // HQ: 생맥주 500cc
  "생맥주 500cc": '3101', // HQ: 생맥주 500cc
  "잎새주": '3103', // HQ: 소주
  "진로": '3103', // HQ: 소주
  "참이슬": '3103', // HQ: 소주
  "카스": '3104', // HQ: 병맥주
  "생맥주 1,000cc": '3102', // HQ: 생맥주 1,000cc
  "생맥주 1,500cc": '3102', // HQ: 생맥주 1,000cc
  "치킨무": '30240', // HQ: 치킨무
  "BBQ 양념치킨 컵소스": '30373', // HQ: BBQ 양념치킨컵소스(40g)
});
export const bbqPhotoPath = (id) => `/bbqcg/assets/menu/${id}.webp`;
export const bbqMenuPhoto = (item) => {
  const id = BBQ_STORE_MENU_PHOTOS[String(item?.name || '').trim()];
  return id ? bbqPhotoPath(id) : '';
};
