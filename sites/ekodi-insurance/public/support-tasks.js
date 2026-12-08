/* EKODI Insurance · LOTTE customer support task registry.
 * Single source of truth for /insurance/support. Each task carries Korean and
 * English copy for every guide field. Official channels are limited to the
 * insurer's verified root addresses; deep links stay in `pendingLinks` until the
 * EKODI link checker confirms them (verified:false links are never rendered).
 * Specific documents, eligibility and effective times differ per policy, so the
 * guide states them as items to confirm with the insurer, never as guarantees. */
(() => {
  'use strict';
  const OFFICIAL = Object.freeze({
    web: 'https://www.lotteins.co.kr/',
    mobile: 'https://m.lotteins.co.kr/',
    callCenter: '1588-3344',
    callCenterTel: 'tel:15883344',
    checkedAt: '2026-12-07',
    source: 'KIRI 보험회사별 연락처·홈페이지 표 (2024) · 공식 홈페이지 직접 확인은 확인필요'
  });
  const CATEGORIES = Object.freeze([
    { id: 'car', ko: '자동차보험', en: 'Car insurance' },
    { id: 'contract', ko: '계약 관리', en: 'Policy management' },
    { id: 'payment', ko: '보험료·납부', en: 'Premiums & payment' },
    { id: 'claim', ko: '보험금 청구', en: 'Claims' },
    { id: 'documents', ko: '증명서·조회', en: 'Documents & records' },
    { id: 'emergency', ko: '사고·긴급출동', en: 'Accidents & emergencies' }
  ]);
  const AUTH = Object.freeze({
    required: { ko: '필요 — 계약자 본인인증·동의 또는 전자서명이 필요한 업무입니다.', en: 'Required — this service needs the policyholder’s own identity verification, consent or e-signature.' },
    depends: { ko: '업무·채널에 따라 다름 — 신청 화면이나 고객센터 안내를 따르세요.', en: 'Depends on the service and channel — follow the insurer’s screen or call-center instructions.' },
    report: { ko: '사고·출동 접수는 전화로 먼저 접수하고, 이후 필요한 확인 절차를 안내받습니다.', en: 'Report by phone first; the insurer will tell you what verification is needed afterwards.' }
  });
  const AGENT = Object.freeze({
    guide: { ko: '설계사는 절차·서류 안내, 공식 화면 이용 방법 설명, 필요 시 본사 문의를 도울 수 있습니다. 본인인증·동의·전자서명은 대신할 수 없습니다.', en: 'Your agent can explain the procedure and documents, show you how to use the official screens and, if needed, ask headquarters. The agent cannot complete identity verification, consent or e-signatures for you.' },
    contract: { ko: '설계사는 변경 내용과 보험료 영향 설명, 신청 경로 안내를 도울 수 있습니다. 계약 변경의 승인 여부는 보험회사가 결정합니다.', en: 'Your agent can explain the change and its premium impact and guide you to the right channel. The insurer decides whether a change is approved.' },
    claim: { ko: '설계사는 준비서류와 접수 경로 안내를 도울 수 있습니다. 보험금 지급 여부와 금액은 보험회사 심사로 결정되며 설계사나 AI가 확정하지 않습니다.', en: 'Your agent can help you prepare documents and find the claim channel. Whether and how much is paid is decided by the insurer’s review — not by the agent or AI.' },
    emergency: { ko: '긴급 상황에서는 설계사보다 보험회사 고객센터에 먼저 전화하세요. 접수 후 설계사에게 알리면 후속 안내를 도울 수 있습니다.', en: 'In an emergency, call the insurer’s customer center first, not your agent. Afterwards, tell your agent so they can help with follow-up.' }
  });
  const CONFIRM_DOCS = { ko: '정확한 필요서류는 계약과 상황에 따라 다르므로 공식 신청 화면 또는 고객센터에서 확인하세요.', en: 'Exact documents depend on your policy and situation — confirm them on the official screen or with the customer center.' };
  const t = (ko, en) => Object.freeze({ ko, en });
  const task = (id, category, fields) => Object.freeze({ id, category, ...fields });

  const TASKS = Object.freeze([
    task('add-driver', 'car', {
      title: t('자동차보험 운전자 추가 및 변경', 'Add or Change a Driver'),
      summary: t('보험에 가입된 차량을 운전할 수 있는 사람(운전자 범위)에 다른 사람을 추가하거나 바꾸는 업무입니다.', 'Adds or changes who is allowed to drive the insured vehicle (the named driver scope).'),
      who: t('원칙적으로 계약자 본인', 'In principle, the policyholder'), auth: 'required', agent: 'contract',
      documents: [t('운전자 정보(이름·생년월일 등 보험회사가 요청하는 항목)', 'Driver details requested by the insurer (name, date of birth, etc.)'), t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('공식 홈페이지·모바일에 로그인하고 본인인증을 합니다.', 'Log in to the official website or mobile site and verify your identity.'), t('자동차보험 계약 변경 메뉴에서 운전자 범위 변경을 선택합니다.', 'Choose the driver-scope change in the car-insurance policy change menu.'), t('추가 보험료와 적용 시작 시각을 확인한 뒤 신청·결제합니다.', 'Check the extra premium and start time, then apply and pay.'), t('변경 완료 안내(문자·증권)를 받은 뒤에 운전합니다.', 'Drive only after you receive the change confirmation (text or policy document).')],
      cautions: t('변경이 완료되기 전에는 새 운전자가 운전하지 마세요. 효력 발생 시각은 신청 화면이나 고객센터 안내로 반드시 확인하세요.', 'Do not let the new driver drive before the change is complete. Always confirm the effective time on the application screen or with the customer center.')
    }),
    task('temporary-driver', 'car', {
      title: t('단기운전자 확대특약', 'Temporary Additional Driver Coverage'),
      summary: t('정해진 짧은 기간 동안 운전자 범위 밖의 사람이 운전할 수 있도록 보장을 넓히는 특약입니다. 가입 가능 여부와 조건은 계약마다 다릅니다.', 'An endorsement that lets someone outside your driver scope drive for a short, fixed period. Availability and conditions vary by policy.'),
      who: t('원칙적으로 계약자 본인', 'In principle, the policyholder'), auth: 'required', agent: 'contract',
      documents: [t('운전할 사람의 정보와 운전 기간', 'Details of the temporary driver and the dates'), t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('공식 채널에서 본인인증 후 특약 가입 가능 여부를 확인합니다.', 'Verify your identity on an official channel and check whether the endorsement is available.'), t('운전 기간과 운전자를 입력하고 보험료를 확인합니다.', 'Enter the driver and dates and review the premium.'), t('결제 후 보장 개시 시각을 확인합니다.', 'After payment, confirm the exact coverage start time.')],
      cautions: t('보장이 시작되기 전에는 운전하지 마세요. 기간이 끝나면 보장도 끝납니다.', 'Do not drive before coverage starts. Coverage ends when the period ends.')
    }),
    task('driver-age', 'car', {
      title: t('운전자 연령 및 범위 변경', 'Driver Age and Eligibility Changes'),
      summary: t('운전 가능 연령(예: 만 ○세 이상)이나 가족·지정 운전자 등 운전 가능 범위를 바꾸는 업무입니다.', 'Changes the minimum driver age or who may drive (family, named drivers, etc.).'),
      who: t('원칙적으로 계약자 본인', 'In principle, the policyholder'), auth: 'required', agent: 'contract',
      documents: [t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('공식 채널에서 본인인증 후 연령·범위 변경을 선택합니다.', 'Verify your identity on an official channel and choose the age/scope change.'), t('변경에 따른 보험료 증감과 적용 시각을 확인합니다.', 'Check how the premium changes and when the change applies.'), t('신청 완료 안내를 받은 뒤 운전합니다.', 'Drive only after you receive confirmation.')],
      cautions: t('범위를 좁히면 보험료가 줄어도 실제 운전자가 보장에서 빠질 수 있습니다. 실제 운전하는 사람을 모두 확인하세요.', 'Narrowing the scope may lower the premium but leave real drivers uncovered. Check everyone who actually drives.')
    }),
    task('change-vehicle', 'car', {
      title: t('자동차보험 차량 변경', 'Change Insured Vehicle'),
      summary: t('차를 바꾸거나 새로 산 경우 보험 대상 차량을 변경하는 업무입니다.', 'Changes the insured vehicle when you replace or buy a car.'),
      who: t('원칙적으로 계약자 본인', 'In principle, the policyholder'), auth: 'required', agent: 'contract',
      documents: [t('새 차량 정보(차량번호·차대번호 등, 보험회사 요청 항목)', 'New vehicle details requested by the insurer (plate number, VIN, etc.)'), t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('차량 인수 전후 가능한 빨리 공식 채널 또는 고객센터에 신청합니다.', 'Apply through an official channel or the customer center as soon as possible around the time you take the car.'), t('보험료 변동과 적용 시각을 확인합니다.', 'Check the premium change and the effective time.'), t('변경 완료 안내를 받습니다.', 'Receive the change confirmation.')],
      cautions: t('변경이 처리되기 전에는 새 차량이 보장되지 않을 수 있습니다. 운행 전에 처리 여부를 확인하세요.', 'The new car may not be covered until the change is processed. Confirm before driving it.')
    }),
    task('policy-changes', 'contract', {
      title: t('보험계약 내용 변경', 'Policy Changes'),
      summary: t('가입금액, 특약, 계약자·수익자 등 계약 내용을 바꾸는 업무입니다. 변경 가능 항목은 상품과 계약마다 다릅니다.', 'Changes such as coverage amounts, riders, or policyholder/beneficiary. What can be changed depends on the product and policy.'),
      who: t('계약자 본인(일부 항목은 피보험자 동의 필요)', 'The policyholder (some changes also need the insured person’s consent)'), auth: 'required', agent: 'contract',
      documents: [t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('변경하려는 항목을 정리하고 공식 채널 또는 고객센터에 문의합니다.', 'List what you want to change and contact an official channel or the customer center.'), t('본인인증·동의·전자서명 등 요구되는 절차를 직접 진행합니다.', 'Complete any required verification, consent or e-signature yourself.'), t('변경 결과와 효력 시점을 확인합니다.', 'Confirm the result and the effective date.')],
      cautions: t('보장을 줄이거나 특약을 해지하면 다시 가입할 때 조건이 달라질 수 있습니다. 결정 전에 충분히 확인하세요.', 'Reducing coverage or removing a rider may change the terms if you want it back later. Check carefully before deciding.')
    }),
    task('premium-payment', 'payment', {
      title: t('보험료 납부', 'Premium Payment'),
      summary: t('정기 보험료, 미납 보험료, 추가 보험료 등을 납부하는 업무입니다.', 'Pay regular, overdue or additional premiums.'),
      who: t('계약자 또는 보험회사가 허용하는 납부자', 'The policyholder or a payer the insurer allows'), auth: 'depends', agent: 'guide',
      documents: [t('납부 수단 정보는 공식 채널 화면에만 입력하세요.', 'Enter payment details only on the insurer’s official screens.')],
      steps: [t('공식 홈페이지·모바일 또는 고객센터에서 납부할 계약과 금액을 확인합니다.', 'Check the policy and amount due on the official website, mobile site or customer center.'), t('안내된 방법으로 납부합니다.', 'Pay using the method shown.'), t('납부 완료 내역을 확인합니다.', 'Check the payment confirmation.')],
      cautions: t('보험료가 밀리면 계약 효력이 멈출 수 있습니다. 카드번호·계좌 비밀번호는 설계사나 에코디에 보내지 마세요.', 'Missed premiums can suspend your coverage. Never send card numbers or account passwords to your agent or EKODI.')
    }),
    task('payment-info', 'payment', {
      title: t('자동이체 및 납부정보 변경', 'Payment Information Changes'),
      summary: t('보험료 자동이체 계좌·카드나 납부일을 바꾸는 업무입니다.', 'Change the bank account, card or date used for automatic premium payments.'),
      who: t('계약자 본인(예금주·카드 명의자 확인 필요)', 'The policyholder (account or card holder confirmation needed)'), auth: 'required', agent: 'guide',
      documents: [t('다른 사람 명의 계좌·카드는 고객센터에 별도 절차를 문의하세요.', 'For an account or card in someone else’s name, ask the customer center about the separate procedure.')],
      steps: [t('공식 채널에서 본인인증을 합니다.', 'Verify your identity on an official channel.'), t('자동이체 정보 변경 메뉴에서 새 납부정보를 직접 입력합니다.', 'Enter the new payment details yourself in the auto-payment change menu.'), t('다음 출금일부터 적용되는지 확인합니다.', 'Confirm from which payment date the change applies.')],
      cautions: t('변경 시점에 따라 이번 달 보험료가 이전 수단에서 출금될 수 있습니다.', 'Depending on timing, this month’s premium may still be taken from the old method.')
    }),
    task('contact-info', 'contract', {
      title: t('주소 및 연락처 변경', 'Update Contact Information'),
      summary: t('주소·휴대폰 번호·이메일 등 보험회사에 등록된 연락처를 바꾸는 업무입니다.', 'Update your address, mobile number or email registered with the insurer.'),
      who: t('계약자 본인', 'The policyholder'), auth: 'required', agent: 'guide',
      documents: [t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('공식 채널에서 본인인증 후 고객정보 변경 메뉴를 엽니다.', 'Verify your identity on an official channel and open the customer-information menu.'), t('새 주소·연락처를 입력하고 저장합니다.', 'Enter and save the new address or contact details.'), t('변경 완료를 확인합니다.', 'Confirm the update.')],
      cautions: t('연락처가 오래되면 만기·미납·청구 안내를 받지 못할 수 있습니다. 휴대폰 번호가 바뀌어 본인인증이 안 되면 고객센터나 담당 설계사에게 문의하세요.', 'Outdated contact details mean you can miss renewal, payment or claim notices. If a new phone number blocks verification, contact the customer center or your agent.')
    }),
    task('submit-claim', 'claim', {
      title: t('보험금 청구', 'Submit an Insurance Claim'),
      summary: t('진료·사고 등으로 보험금을 청구하는 업무입니다. 지급 여부와 금액은 보험회사 심사로 결정됩니다.', 'Claim benefits after treatment, an accident, etc. Payment is decided by the insurer’s review.'),
      who: t('청구권자(보험수익자 등). 적법한 위임 절차가 있으면 대리 청구가 가능한지 보험회사에 확인하세요.', 'The person entitled to claim (e.g. the beneficiary). Ask the insurer whether a lawful power-of-attorney claim is possible.'), auth: 'depends', agent: 'claim',
      documents: [t('진료비 영수증·진료비 세부내역서 등 비용 증빙', 'Proof of costs, e.g. receipts and itemized medical bills'), t('보험회사가 요구하는 진단·치료·사고 확인 서류', 'Diagnosis, treatment or accident documents the insurer requests'), t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('가입한 보험과 청구 대상(통원·입원·수술·사고 등)을 확인합니다.', 'Identify the policy and what you are claiming for (outpatient, hospital stay, surgery, accident, etc.).'), t('공식 청구 채널(홈페이지·모바일·고객센터)에서 필요서류를 확인합니다.', 'Check the required documents on an official claim channel (website, mobile, call center).'), t('서류를 제출하고 접수번호를 보관합니다.', 'Submit the documents and keep the claim number.')],
      cautions: t('청구에는 기한(소멸시효)이 있습니다. 상세 의료기록을 에코디 AI나 설계사에게 보내지 말고 공식 채널에만 제출하세요.', 'Claims have time limits. Do not send detailed medical records to EKODI AI or your agent — submit them only through official channels.')
    }),
    task('track-claim', 'claim', {
      title: t('보험금 청구 진행 조회', 'Track an Insurance Claim'),
      summary: t('접수한 보험금 청구의 처리 단계와 추가 서류 요청 여부를 확인합니다.', 'Check the status of a submitted claim and any requests for more documents.'),
      who: t('청구인 본인', 'The claimant'), auth: 'required', agent: 'claim',
      documents: [t('청구 접수번호(있는 경우)', 'Claim reference number, if you have one')],
      steps: [t('공식 채널에서 본인인증 후 청구 조회 메뉴를 엽니다.', 'Verify your identity on an official channel and open the claim-status menu.'), t('추가 서류 요청이 있으면 안내에 따라 제출합니다.', 'If more documents are requested, submit them as instructed.')],
      cautions: t('처리 기간은 청구 내용에 따라 다릅니다. 진행 상황은 보험회사 공식 안내가 우선합니다.', 'Processing time varies. The insurer’s official status is what counts.')
    }),
    task('policy-documents', 'documents', {
      title: t('보험증권 발급', 'Obtain Policy Documents'),
      summary: t('보험증권이나 약관 등 계약 서류를 다시 받는 업무입니다.', 'Get a copy of your policy certificate or terms and conditions.'),
      who: t('계약자 본인', 'The policyholder'), auth: 'required', agent: 'guide',
      documents: [t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('공식 채널에서 본인인증 후 증명서·증권 발급 메뉴를 엽니다.', 'Verify your identity and open the certificate/policy document menu.'), t('발급 방법(출력·이메일 등)을 선택합니다.', 'Choose how to receive it (print, email, etc.).')],
      cautions: t('증권 전체 이미지를 메신저로 다른 사람에게 보내지 마세요. 개인정보가 들어 있습니다.', 'Do not share a full image of your policy over messengers — it contains personal data.')
    }),
    task('insurance-certificate', 'documents', {
      title: t('보험가입증명서 발급', 'Obtain Insurance Certificates'),
      summary: t('보험에 가입되어 있음을 증명하는 서류를 발급받는 업무입니다(예: 자동차보험 가입증명).', 'Get proof that you are insured (e.g. car-insurance certificate).'),
      who: t('계약자 본인', 'The policyholder'), auth: 'required', agent: 'guide',
      documents: [t('제출처가 요구하는 증명서 종류를 먼저 확인하세요.', 'First check which certificate the receiving organization needs.')],
      steps: [t('공식 채널에서 본인인증 후 증명서 발급 메뉴를 엽니다.', 'Verify your identity and open the certificate menu.'), t('필요한 증명서를 선택해 발급합니다.', 'Select and issue the certificate you need.')],
      cautions: t('필요한 증명서 종류가 다르면 다시 발급해야 할 수 있습니다.', 'If you pick the wrong certificate type you may need to issue it again.')
    }),
    task('view-policies', 'documents', {
      title: t('보험계약 조회', 'View Insurance Policies'),
      summary: t('가입한 계약의 보장 내용, 보험기간, 납입 상태를 확인합니다.', 'Check your coverage, policy period and payment status.'),
      who: t('계약자 본인', 'The policyholder'), auth: 'required', agent: 'guide',
      documents: [t('별도 서류 없이 본인인증으로 조회하는 경우가 일반적입니다(확인필요).', 'Usually done with identity verification only (to be confirmed).')],
      steps: [t('공식 홈페이지·모바일에 로그인하고 본인인증을 합니다.', 'Log in to the official website or mobile site and verify your identity.'), t('계약조회 메뉴에서 계약을 선택합니다.', 'Select the policy in the policy-inquiry menu.')],
      cautions: t('에코디보험 "내 보험" 화면은 직접 기록한 내용만 보여 주며 보험회사 계약정보를 불러오지 않습니다.', 'EKODI Insurance “My insurance” only shows what you entered yourself; it does not load data from the insurer.')
    }),
    task('cancellation-refund', 'contract', {
      title: t('보험계약 해지 및 환급', 'Cancellation and Refunds'),
      summary: t('보험계약을 해지하고 해지환급금이 있는지 확인하는 업무입니다.', 'Cancel a policy and check whether any surrender refund applies.'),
      who: t('계약자 본인', 'The policyholder'), auth: 'required', agent: 'contract',
      documents: [t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('해지 전 예상 환급금과 잃게 되는 보장을 공식 채널에서 확인합니다.', 'Before cancelling, check the expected refund and the coverage you will lose on an official channel.'), t('본인인증·서명 등 요구 절차를 직접 진행합니다.', 'Complete the required verification and signature yourself.'), t('해지 효력일과 환급 입금 일정을 확인합니다.', 'Confirm the cancellation date and when the refund will be paid.')],
      cautions: t('해지하면 보장이 끝나고, 나중에 다시 가입할 때 조건이 불리해질 수 있습니다. 환급금은 낸 보험료보다 적을 수 있습니다.', 'Cancelling ends your coverage, and rejoining later may be on worse terms. The refund can be less than the premiums you paid.')
    }),
    task('policy-loan', 'contract', {
      title: t('보험계약대출', 'Policy Loans'),
      summary: t('해지환급금 범위 안에서 대출을 받을 수 있는 상품인지 확인하고 신청하는 업무입니다. 모든 계약이 가능한 것은 아닙니다.', 'Borrow against a policy’s surrender value, where the product allows it. Not every policy is eligible.'),
      who: t('계약자 본인', 'The policyholder'), auth: 'required', agent: 'guide',
      documents: [t(CONFIRM_DOCS.ko, CONFIRM_DOCS.en)],
      steps: [t('공식 채널에서 대출 가능 여부·한도·이자율을 확인합니다.', 'Check eligibility, limit and interest rate on an official channel.'), t('본인인증 후 신청하고 상환 방법을 확인합니다.', 'Apply after identity verification and confirm how to repay.')],
      cautions: t('대출 이자가 쌓이면 환급금과 보장에 영향을 줄 수 있습니다.', 'Unpaid loan interest can reduce your refund and affect coverage.')
    }),
    task('car-accident', 'emergency', {
      title: t('자동차 사고접수', 'Report a Car Accident'),
      summary: t('교통사고가 났을 때 보험회사에 사고를 접수하는 업무입니다.', 'Report a traffic accident to the insurer.'),
      who: t('운전자·계약자 등 사고 당사자', 'The driver, policyholder or others involved'), auth: 'report', agent: 'emergency',
      documents: [t('사고 장소·시간, 상대 차량 정보, 현장 사진(안전한 경우)', 'Location and time, the other vehicle’s details, scene photos (only if safe)')],
      steps: [t('먼저 안전을 확보하고, 다친 사람이 있으면 119에 신고합니다.', 'Get to safety first. If anyone is hurt, call 119.'), t('보험회사 고객센터에 전화해 사고를 접수합니다.', 'Call the insurer’s customer center to report the accident.'), t('접수번호를 받아 두고 이후 안내를 따릅니다.', 'Keep the claim number and follow the next instructions.')],
      cautions: t('현장에서 과실이나 합의를 확정하지 마세요. 운영시간과 접수 방법은 보험회사 공식 안내를 확인하세요(확인필요).', 'Do not admit fault or settle at the scene. Confirm operating hours and reporting options with the insurer (to be confirmed).')
    }),
    task('roadside-assistance', 'emergency', {
      title: t('긴급출동 서비스', 'Roadside Assistance'),
      summary: t('배터리 방전, 타이어 펑크, 견인 등이 필요할 때 긴급출동을 요청하는 업무입니다. 제공 범위와 횟수는 가입한 특약에 따라 다릅니다.', 'Request help for a flat battery, flat tyre, towing, etc. What is included and how often depends on your endorsement.'),
      who: t('보험 가입 차량의 운전자', 'The driver of the insured vehicle'), auth: 'report', agent: 'emergency',
      documents: [t('차량번호와 현재 위치', 'Plate number and your current location')],
      steps: [t('안전한 곳으로 이동하고 비상등을 켭니다.', 'Move to a safe place and turn on hazard lights.'), t('보험회사 고객센터에 전화해 긴급출동을 요청합니다.', 'Call the insurer’s customer center and request roadside assistance.'), t('출동 예정 시간과 비용 부담 여부를 확인합니다.', 'Check the expected arrival time and whether any cost applies.')],
      cautions: t('특약 범위를 넘는 서비스는 비용이 발생할 수 있습니다. 전용 출동번호가 있다면 공식 안내로 확인하세요(확인필요).', 'Services beyond your endorsement may cost extra. Check the insurer’s official notice for any dedicated roadside number (to be confirmed).')
    })
  ]);

  const NOTICE = Object.freeze({
    ko: [
      '저는 롯데손해보험 보험설계사이지만, 계약자 본인의 인증, 동의 또는 전자서명이 필요한 보험 업무는 고객을 대신하여 처리할 수 없습니다.',
      '이러한 업무는 롯데손해보험 공식 홈페이지, 모바일 홈페이지 또는 고객센터를 통해 해당 계약에 필요한 절차에 따라 직접 신청해 주시기 바랍니다.',
      '다만 언어소통의 어려움, 외국인등록정보 문제, 본인인증 오류 또는 특별한 상황이 있는 경우에는 담당 설계사인 저에게 직접 전화해 주십시오.',
      '필요한 경우 롯데손해보험 본사와 협의하여 가능한 해결 방법과 필요한 절차를 안내해 드리겠습니다. 본사 협의가 계약 변경 승인이나 대리처리를 보장하는 것은 아닙니다.'
    ],
    en: [
      'Although I am a LOTTE Insurance agent, certain insurance services require the policyholder’s personal identity verification, consent, or electronic signature.',
      'I cannot complete these required procedures on your behalf.',
      'Please use the official LOTTE Insurance website, mobile website, or customer service center to complete the applicable procedures yourself.',
      'However, if you experience language difficulties, identity verification problems, foreign resident registration issues, or other special circumstances, please call me directly.',
      'When necessary, I can consult LOTTE Insurance headquarters to help you find an appropriate solution and clarify the required procedures.',
      'Consultation with headquarters does not guarantee approval or authorize me to act in your place.'
    ],
    titleKo: '롯데손해보험 고객 중요 안내',
    titleEn: 'Important Notice for LOTTE Insurance Customers'
  });

  // Notices (INS-NOTICE-001): bilingual, dated, newest first. Insurer-procedure
  // or legal notices are published only after super-administrator review
  // (and insurer review where required) — through a reviewed PR.
  const NOTICES = Object.freeze([
    Object.freeze({ id: 'weekly-link-check', date: '2026-12-08', title: t('공식 링크 주간 점검 시작', 'Weekly official-link check started'), body: t('매주 월요일 롯데손해보험 공식 홈페이지·모바일과 이 안내 페이지가 정상적으로 열리는지 자동으로 점검합니다. 바뀐 내용이 확인되면 검토 후 안내를 고칩니다.', 'Every Monday we automatically check that LOTTE Insurance’s official website, mobile site and this guide open correctly. If something has changed, the guide is updated after review.') }),
    Object.freeze({ id: 'privacy-reminder', date: '2026-12-08', title: t('개인정보 보호 안내', 'Privacy reminder'), body: t('에코디와 설계사는 비밀번호·인증번호·주민등록번호·외국인등록번호·카드번호를 요청하지 않습니다. 이런 요청을 받으면 응하지 말고 공식 고객센터(1588-3344)에 확인하세요.', 'EKODI and your agent never ask for passwords, verification codes, resident or foreign registration numbers, or card numbers. If anyone asks, do not reply and check with the official customer center (1588-3344).') }),
    Object.freeze({ id: 'support-center-open', date: '2026-12-07', title: t('한국어·영어 고객지원 안내 시작', 'Korean and English customer support guide launched'), body: t('롯데손해보험 고객을 위한 업무별 안내(직접 신청·설계사 상담·사고접수·긴급출동·자주 묻는 질문)를 한국어와 영어로 제공합니다. 에코디보험은 롯데손해보험 공식 홈페이지가 아닌 독립 안내 서비스입니다.', 'Service-by-service guides for LOTTE Insurance customers (self-service, agent support, accident reports, roadside assistance, FAQ) are now available in Korean and English. EKODI Insurance is an independent guide, not LOTTE Insurance’s official website.') })
  ]);
  const FAQ = Object.freeze([
    { q: t('설계사가 운전자 추가를 대신 해 줄 수 있나요?', 'Can my agent add a driver for me?'), a: t('계약자 본인인증·동의·전자서명이 필요한 업무는 설계사가 대신할 수 없습니다. 공식 홈페이지·모바일·고객센터에서 직접 신청하고, 진행이 어려우면 담당 설계사에게 전화하세요.', 'No. Services that need the policyholder’s identity verification, consent or e-signature cannot be done by the agent. Apply yourself on the official website, mobile site or customer center, and call your agent if you get stuck.') },
    { q: t('외국인등록번호로 본인인증이 안 돼요.', 'Identity verification fails with my foreign resident registration number.'), a: t('인증 오류 화면을 메모하고(번호 자체는 보내지 마세요) 고객센터 또는 담당 설계사에게 전화하세요. 필요하면 설계사가 본사에 가능한 절차를 문의합니다.', 'Note the error message (do not send the number itself) and call the customer center or your agent. If needed, your agent can ask headquarters about available options.') },
    { q: t('에코디보험은 롯데손해보험 공식 사이트인가요?', 'Is EKODI Insurance LOTTE Insurance’s official website?'), a: t('아닙니다. 에코디보험은 독립적인 고객지원·설계사 상담 안내 서비스입니다. 계약 업무는 보험회사 공식 채널에서 처리됩니다.', 'No. EKODI Insurance is an independent customer-support and agent-consultation guide. Policy transactions happen on the insurer’s official channels.') },
    { q: t('AI가 보험금 지급 여부를 알려 주나요?', 'Can the AI tell me whether my claim will be paid?'), a: t('아니요. AI는 준비 방법과 공식 경로를 안내할 뿐이며 보장·지급·계약 승인 여부를 확정하지 않습니다.', 'No. The AI only explains how to prepare and where to go; it never confirms coverage, payment or approval.') },
    { q: t('어떤 정보를 보내면 안 되나요?', 'What should I never send?'), a: t('주민등록번호·외국인등록번호, 인증번호, 비밀번호, 카드번호·금융인증정보, 상세 의료기록은 에코디나 설계사에게 보내지 마세요.', 'Never send resident or foreign registration numbers, verification codes, passwords, card or banking credentials, or detailed medical records to EKODI or your agent.') }
  ]);

  // AI assistant copy (INS-AI-ROUTE-001): bilingual templates used by /insurance
  // to route a question to the matching task guide. {placeholders} are filled
  // by app.js. The AI never changes a policy or confirms coverage/payment.
  const AI = Object.freeze({
    task: t('「{title}」 업무입니다. {summary} 본인인증: {auth} {agent} 공식 신청 경로와 단계별 안내: {link} — AI는 계약을 대신 변경하거나 승인·보장·지급을 확정하지 않습니다.', '{title} ({titleKo}): {summary} Identity verification: {auth} {agent} Step-by-step guide with the official LOTTE Insurance channels: {link} — I can’t change your policy or confirm approval, coverage or payment.'),
    identity: t('본인인증은 롯데손해보험 공식 홈페이지·모바일·고객센터(1588-3344)에서 계약자 본인만 진행할 수 있습니다. 외국인등록정보 불일치나 언어 문제로 인증이 안 되면 먼저 고객센터에 문의하시고, 해결되지 않으면 담당 설계사에게 전화해 주세요. 필요하면 설계사가 본사와 가능한 절차를 협의합니다(승인·대리처리를 보장하지 않음). 인증번호·비밀번호·외국인등록번호는 에코디나 설계사에게 보내지 마세요. 안내: {link}', 'Identity verification (본인인증) can only be completed by you on LOTTE Insurance’s official website, mobile site or customer center (1588-3344). If it fails because of your foreign resident registration (외국인등록) details or a language barrier, call the customer center first; if it is still not resolved, call your agent, who can consult headquarters about possible procedures (this does not guarantee approval). Never send verification codes, passwords or your registration number to EKODI or the agent. More: {link}'),
    // Hand-off summary labels are shown to the agent in both languages at once.
    summaryEmpty: 'AI 상담 후 설계사 전화연락 요청 / Call-back requested after AI chat',
    summaryEnglish: '[상담언어: 영어 / English]',
    summaryService: '[업무 / Service: {list}]',
    summaryIdentity: '[본인인증 문제 / Identity verification issue]'
  });
  window.EKODI_INSURANCE_SUPPORT = Object.freeze({ version: '2026-12-07.1', OFFICIAL, CATEGORIES, AUTH, AGENT, AI, NOTICES, TASKS, NOTICE, FAQ });
})();
