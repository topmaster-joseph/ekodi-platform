// 에코디교육 ↔ 에코디학습 콘텐츠 연동 현황 (공개 메타데이터만, 자격증명 없이 조회)
(function () {
  var status = document.getElementById('eduLearningLinkStatus');
  if (!status || !window.fetch) return;
  // 교육 사이트 계층이 '/'로 시작하는 경로를 /edu/...로 바꾸므로 전체 주소를 쓴다(같은 출처).
  fetch('https://ekodi.kr/api/learning/content', { credentials: 'omit', headers: { accept: 'application/json' }, cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('unavailable'); return r.json(); })
    .then(function (d) {
      var entries = Array.isArray(d && d.entries) ? d.entries : [];
      if (!entries.length) throw new Error('empty');
      var learn = 0, teachable = 0, unverified = 0, verified = 0;
      entries.forEach(function (e) {
        if (e.service === 'learn') learn++;
        if (e.uses && e.uses.teaching === 'grant_required') teachable++;
        if (e.uses && e.uses.teaching === 'not_verified') unverified++;
        if (e.verification === 'verified') verified++;
      });
      status.textContent = '에코디학습 콘텐츠 ' + entries.length + '개(학습 ' + learn + '·교육 ' + (entries.length - learn) + ') · '
        + '승인 교육자 강의용 이용 가능 ' + teachable + '개 · 권리 미확인 ' + unverified + '개 · 전문가 검증 완료 ' + verified + '개';
    })
    .catch(function () { status.textContent = '에코디학습 콘텐츠 현황을 지금 불러오지 못했습니다. 콘텐츠 라이브러리에서 직접 확인해 주세요.'; });
})();
