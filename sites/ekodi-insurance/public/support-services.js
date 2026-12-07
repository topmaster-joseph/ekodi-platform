/* LOTTE Insurance customer support catalog (INS-SUPPORT-001)
 * Rules
 * - officialUrl is only set for an insurer page recorded as an official source
 *   (PR #11390, checked 2026-12-07). Every other service links to the insurer's
 *   official home / mobile site and customer center and is flagged
 *   linkStatus:'homepage' (deep link needs verification — 확인필요).
 * - Never claim the agent can complete identity verification, consent or
 *   e-signatures. Never promise approval, coverage or payment.
 */
window.EKODI_INSURANCE_SUPPORT=(()=>{
const OFFICIAL=Object.freeze({
  web:'https://www.lotteins.co.kr/',
  mobile:'https://m.lotteins.co.kr/',
  customerCenter:'https://lotteins.co.kr/web/C/D/K/cdk160.jsp',
  carChange:'https://m.lotteins.co.kr/mobins_car_modify.jsp',
  phone:'1588-3344',
  checkedAt:'2026-12-07'
});
const AGENT={
  ko:'설계사는 절차와 준비사항을 안내하고, 필요하면 본사에 문의해 가능한 방법을 확인해 드릴 수 있습니다. 계약자 본인인증·동의·전자서명은 대신할 수 없습니다.',
  en:'Your agent can explain the procedure and what to prepare, and can ask headquarters about available options when needed. The agent cannot complete the policyholder’s identity verification, consent or electronic signature.'
};
const CATEGORIES=Object.freeze([
  {id:'car',ko:'자동차보험',en:'Car insurance',icon:'🚗'},
  {id:'policy',ko:'계약관리',en:'Policy management',icon:'📄'},
  {id:'payment',ko:'보험료',en:'Premiums',icon:'💳'},
  {id:'claim',ko:'보험금',en:'Claims',icon:'🧾'},
  {id:'emergency',ko:'사고·긴급',en:'Accident & emergency',icon:'🚨'}
]);
const S=(id,cat,identity,linkStatus,officialUrl,ko,en)=>Object.freeze({id,cat,identity,linkStatus,officialUrl,ko:Object.freeze(ko),en:Object.freeze(en)});
const SERVICES=Object.freeze([
S('add-driver','car','required','verified',OFFICIAL.carChange,{
  title:'자동차보험 운전자 추가 및 변경',desc:'계약된 차량을 운전할 수 있는 사람(운전자 범위)에 새 운전자를 추가하거나 변경합니다.',
  who:'계약자 본인(공식 채널 본인인증). 그 밖의 신청 가능 여부는 고객센터에 확인하세요.',
  docs:['계약자 본인인증 수단(휴대폰 등)','증권번호 또는 차량번호','추가할 운전자 정보(공식 화면에서 직접 입력)'],
  steps:['공식 모바일 홈페이지의 자동차보험 변경 메뉴로 이동','계약자 본인인증','운전자 범위·연령 등 변경 내용 입력','추가 보험료 확인 후 결제·동의','변경 완료 및 효력 발생 시각 확인'],
  caution:'변경은 공식 처리 완료 후 안내된 시각부터 효력이 생깁니다. 효력 발생 전에는 새 운전자가 운전하지 마세요.'
},{
  title:'Add or Change a Driver',desc:'Add or change who may drive the insured vehicle (driver restriction).',
  who:'The policyholder, after identity verification on an official channel. Ask customer service whether anyone else may apply.',
  docs:['Policyholder’s identity verification method (e.g. mobile phone)','Policy number or vehicle registration number','Details of the new driver (entered directly on the official page)'],
  steps:['Open the car insurance change menu on the official mobile website','Verify the policyholder’s identity','Enter the new driver restriction, age range, etc.','Check any extra premium, then pay and consent','Confirm completion and the exact effective time'],
  caution:'The change takes effect only from the time stated after official processing. The new driver must not drive before then.'
}),
S('temp-driver','car','required','homepage',OFFICIAL.carChange,{
  title:'단기운전자 확대특약',desc:'정해진 짧은 기간 동안 운전자 범위를 넓히는 특약입니다. 가입 가능 여부와 조건은 계약마다 다릅니다.',
  who:'계약자 본인(공식 채널 본인인증).',
  docs:['계약자 본인인증 수단','증권번호 또는 차량번호','운전할 기간과 운전자 정보'],
  steps:['공식 채널에서 특약 가입 가능 여부 확인','계약자 본인인증','기간·운전자 정보 입력','보험료 확인 후 결제·동의','보장 시작 시각 확인'],
  caution:'보장 시작 시각 이전에는 운전하지 마세요. 정확한 메뉴 위치는 공식 홈페이지 또는 고객센터에서 확인하세요(확인필요).'
},{
  title:'Temporary Additional Driver Coverage',desc:'An endorsement that widens the driver restriction for a short, fixed period. Availability and conditions differ by policy.',
  who:'The policyholder, after identity verification on an official channel.',
  docs:['Policyholder’s identity verification method','Policy number or vehicle registration number','Driving period and driver details'],
  steps:['Check eligibility on an official channel','Verify the policyholder’s identity','Enter the period and driver details','Check the premium, then pay and consent','Confirm when coverage starts'],
  caution:'Do not drive before coverage starts. Confirm the exact menu on the official website or with customer service (needs verification).'
}),
S('driver-age','car','required','verified',OFFICIAL.carChange,{
  title:'운전자 연령 및 범위 변경',desc:'운전자 연령 한정이나 운전자 범위(본인·부부·가족 등)를 변경합니다.',
  who:'계약자 본인(공식 채널 본인인증).',
  docs:['계약자 본인인증 수단','증권번호 또는 차량번호'],
  steps:['공식 자동차보험 변경 메뉴로 이동','계약자 본인인증','연령·범위 변경 내용 선택','보험료 변동 확인 후 결제·동의','효력 발생 시각 확인'],
  caution:'범위를 줄이면 보험료 환급이, 넓히면 추가 보험료가 생길 수 있습니다. 효력 발생 시각 전 운전에 주의하세요.'
},{
  title:'Driver Age and Eligibility Changes',desc:'Change the minimum driver age or who may drive (policyholder only, couple, family, etc.).',
  who:'The policyholder, after identity verification on an official channel.',
  docs:['Policyholder’s identity verification method','Policy number or vehicle registration number'],
  steps:['Open the official car insurance change menu','Verify the policyholder’s identity','Choose the new age or driver range','Check the premium change, then pay and consent','Confirm the effective time'],
  caution:'Narrowing the range may produce a refund; widening it may require extra premium. Take care not to drive outside the old range before the change is effective.'
}),
S('change-vehicle','car','required','verified',OFFICIAL.carChange,{
  title:'자동차보험 차량 변경',desc:'차량을 바꾼 경우 보험 계약의 피보험 차량을 새 차량으로 변경(대체)합니다.',
  who:'계약자 본인(공식 채널 본인인증) 또는 고객센터 상담.',
  docs:['계약자 본인인증 수단','새 차량 정보(차량번호·차종 등, 공식 화면 입력)','보험사가 요청하는 경우 차량 등록 관련 서류'],
  steps:['공식 자동차보험 변경 메뉴 또는 고객센터 이용','계약자 본인인증','새 차량 정보 입력','보험료 변동 확인 후 결제·동의','변경 완료 시각 확인'],
  caution:'새 차량을 운행하기 전에 변경을 완료하세요. 처리 방법은 계약 상태에 따라 다를 수 있습니다.'
},{
  title:'Change Insured Vehicle',desc:'When you replace your car, change the insured vehicle on your policy.',
  who:'The policyholder after identity verification on an official channel, or via customer service.',
  docs:['Policyholder’s identity verification method','New vehicle details (plate number, model; entered on the official page)','Vehicle registration documents if the insurer asks'],
  steps:['Use the official car insurance change menu or customer service','Verify the policyholder’s identity','Enter the new vehicle details','Check the premium change, then pay and consent','Confirm when the change is complete'],
  caution:'Complete the change before driving the new vehicle. The procedure may differ depending on your policy.'
}),
S('policy-change','policy','required','homepage',null,{
  title:'보험계약 내용 변경',desc:'가입금액·특약·납입 조건 등 계약 내용을 변경합니다. 변경 가능 범위는 상품과 계약마다 다릅니다.',
  who:'계약자 본인. 변경 내용에 따라 피보험자 동의가 필요할 수 있습니다.',
  docs:['계약자 본인인증 수단','증권번호','보험사가 요청하는 서류'],
  steps:['공식 홈페이지·모바일 또는 고객센터에서 변경 가능 여부 확인','본인인증','변경 내용 신청','필요 시 동의·전자서명','처리 결과와 효력 시점 확인'],
  caution:'보장 축소·해지성 변경은 되돌리기 어려울 수 있습니다. 결정 전 충분히 설명을 들으세요.'
},{
  title:'Policy Changes',desc:'Change coverage amounts, riders, payment terms, etc. What can be changed depends on the product and policy.',
  who:'The policyholder. Some changes also require the insured person’s consent.',
  docs:['Policyholder’s identity verification method','Policy number','Documents requested by the insurer'],
  steps:['Check eligibility on the official website, mobile site or with customer service','Verify your identity','Apply for the change','Give consent or e-sign if required','Confirm the result and effective date'],
  caution:'Reducing coverage may be hard to reverse. Get a full explanation before deciding.'
}),
S('premium-payment','payment','may','homepage',null,{
  title:'보험료 납부',desc:'미납 보험료나 회차 보험료를 납부합니다.',
  who:'계약자 또는 보험사가 허용하는 납부자.',
  docs:['증권번호 또는 계약 조회 정보','납부 수단'],
  steps:['공식 홈페이지·모바일 또는 고객센터에서 납부 메뉴 확인','계약 조회(본인인증이 필요할 수 있음)','납부 금액 확인','납부','납부 완료 확인'],
  caution:'미납이 계속되면 계약 효력이 정지될 수 있습니다. 개인 계좌로 보험료를 보내지 말고 공식 채널로만 납부하세요.'
},{
  title:'Premium Payment',desc:'Pay overdue or scheduled premiums.',
  who:'The policyholder or a payer the insurer allows.',
  docs:['Policy number or policy lookup details','Payment method'],
  steps:['Find the payment menu on the official website, mobile site or via customer service','Look up the policy (identity verification may be required)','Check the amount due','Pay','Confirm the payment'],
  caution:'Continued non-payment can suspend your coverage. Never send premiums to a personal account — pay only through official channels.'
}),
S('payment-info','payment','required','homepage',null,{
  title:'자동이체 및 납부정보 변경',desc:'자동이체 계좌·카드 등 보험료 납부 수단을 변경합니다.',
  who:'계약자 본인. 타인 명의 계좌·카드는 별도 확인이 필요합니다.',
  docs:['계약자 본인인증 수단','새 납부 계좌·카드 정보(공식 화면에 직접 입력)'],
  steps:['공식 홈페이지·모바일 또는 고객센터 이용','본인인증','새 납부 정보 입력·동의','변경 결과 확인'],
  caution:'계좌번호·카드번호는 공식 화면에만 입력하세요. 에코디와 설계사는 이 정보를 받지 않습니다.'
},{
  title:'Payment Information Changes',desc:'Change the bank account or card used for automatic premium payments.',
  who:'The policyholder. Accounts or cards in another person’s name need separate confirmation.',
  docs:['Policyholder’s identity verification method','New account or card details (entered only on the official page)'],
  steps:['Use the official website, mobile site or customer service','Verify your identity','Enter the new payment details and consent','Confirm the change'],
  caution:'Enter account or card numbers only on official pages. EKODI and your agent never accept this information.'
}),
S('contact-update','policy','required','homepage',null,{
  title:'주소 및 연락처 변경',desc:'보험 안내를 받을 주소·휴대폰 번호·이메일을 변경합니다.',
  who:'계약자 본인.',
  docs:['계약자 본인인증 수단'],
  steps:['공식 홈페이지·모바일에서 고객정보 변경 메뉴 확인','본인인증','새 연락처 입력','변경 확인'],
  caution:'연락처가 바뀌면 만기·미납·보험금 안내를 받지 못할 수 있으니 바로 변경하세요.'
},{
  title:'Update Contact Information',desc:'Update the address, mobile number or email the insurer uses to contact you.',
  who:'The policyholder.',
  docs:['Policyholder’s identity verification method'],
  steps:['Find the customer information menu on the official website or mobile site','Verify your identity','Enter the new contact details','Confirm the change'],
  caution:'Update promptly — otherwise you may miss notices about renewals, overdue premiums or claims.'
}),
S('claim','claim','required','homepage',null,{
  title:'보험금 청구',desc:'사고·질병·상해 등으로 보험금을 청구합니다. 지급 여부는 약관과 보험사 심사로 결정됩니다.',
  who:'보험금 청구권자(보통 피보험자 또는 수익자). 적법한 위임 절차는 보험사에 확인하세요.',
  docs:['보험사가 요청하는 청구서','영수증·진료비 세부내역서 등 증빙','청구권자 본인확인'],
  steps:['공식 홈페이지·모바일 또는 고객센터에서 청구 방법 확인','청구권자 본인인증','청구서 작성·서류 제출','접수 번호 확인','진행 상황 조회'],
  caution:'에코디 AI와 설계사는 지급 여부를 확정할 수 없습니다. 상세 의료기록을 에코디에 보내지 마세요.'
},{
  title:'Submit an Insurance Claim',desc:'Claim benefits for an accident, illness or injury. Payment depends on your policy terms and the insurer’s review.',
  who:'The person entitled to claim (usually the insured or beneficiary). Ask the insurer about lawful representation.',
  docs:['Claim form requested by the insurer','Receipts, itemized medical bills or other evidence','Identity verification of the claimant'],
  steps:['Check how to claim on the official website, mobile site or with customer service','Verify the claimant’s identity','Fill in the claim and submit documents','Note the claim number','Track progress'],
  caution:'Neither EKODI AI nor your agent can confirm whether a claim will be paid. Do not send detailed medical records to EKODI.'
}),
S('claim-track','claim','required','homepage',null,{
  title:'보험금 청구 진행 조회',desc:'접수한 보험금 청구의 처리 상태를 확인합니다.',
  who:'청구권자 본인.',
  docs:['본인인증 수단','접수 번호(있는 경우)'],
  steps:['공식 홈페이지·모바일에서 청구 조회 메뉴 확인','본인인증','처리 상태 확인','추가 서류 요청이 있으면 제출'],
  caution:'추가 서류 요청 문자를 받으면 공식 채널인지 먼저 확인하세요.'
},{
  title:'Track an Insurance Claim',desc:'Check the status of a claim you have submitted.',
  who:'The claimant.',
  docs:['Identity verification method','Claim number (if you have one)'],
  steps:['Find the claim inquiry menu on the official website or mobile site','Verify your identity','Check the status','Submit additional documents if requested'],
  caution:'If you receive a text asking for more documents, first make sure it comes from an official channel.'
}),
S('policy-docs','policy','required','homepage',null,{
  title:'보험증권 발급',desc:'보험증권을 재발급받거나 내려받습니다.',
  who:'계약자 본인.',
  docs:['계약자 본인인증 수단'],
  steps:['공식 홈페이지·모바일 또는 고객센터에서 증명서 발급 메뉴 확인','본인인증','증권 선택 후 발급','저장·인쇄'],
  caution:'증권 전체 이미지를 에코디에 올리거나 보내지 마세요.'
},{
  title:'Obtain Policy Documents',desc:'Reissue or download your policy document.',
  who:'The policyholder.',
  docs:['Policyholder’s identity verification method'],
  steps:['Find the certificate menu on the official website, mobile site or via customer service','Verify your identity','Select the policy and issue the document','Save or print'],
  caution:'Do not upload or send full policy document images to EKODI.'
}),
S('certificate','policy','required','homepage',null,{
  title:'보험가입증명서 발급',desc:'제출용 보험가입증명서(자동차보험 가입증명 등)를 발급합니다.',
  who:'계약자 본인.',
  docs:['계약자 본인인증 수단','제출처에서 요구하는 증명서 종류'],
  steps:['공식 홈페이지·모바일 또는 고객센터에서 증명서 발급 메뉴 확인','본인인증','증명서 종류 선택','발급·저장'],
  caution:'제출처가 요구하는 발급일·형식을 미리 확인하세요.'
},{
  title:'Obtain Insurance Certificates',desc:'Issue a certificate of insurance for submission (e.g. proof of car insurance).',
  who:'The policyholder.',
  docs:['Policyholder’s identity verification method','The certificate type required by the recipient'],
  steps:['Find the certificate menu on the official website, mobile site or via customer service','Verify your identity','Choose the certificate type','Issue and save'],
  caution:'Check the issue date and format the recipient requires.'
}),
S('policy-view','policy','required','homepage',null,{
  title:'보험계약 조회',desc:'가입한 계약의 보장 내용·납입 상태·만기 등을 확인합니다.',
  who:'계약자 본인.',
  docs:['본인인증 수단'],
  steps:['공식 홈페이지·모바일 로그인 또는 본인인증','계약 목록 확인','보장·납입 상세 확인'],
  caution:'보장 여부 판단이 필요하면 약관과 공식 안내를 기준으로 확인하세요.'
},{
  title:'View Insurance Policies',desc:'See your policies’ coverage, payment status and maturity.',
  who:'The policyholder.',
  docs:['Identity verification method'],
  steps:['Log in or verify your identity on the official website or mobile site','View your policy list','Check coverage and payment details'],
  caution:'For coverage questions, rely on the policy terms and official guidance.'
}),
S('cancellation','policy','required','homepage',null,{
  title:'보험계약 해지 및 환급',desc:'계약을 해지하고 해지환급금을 받습니다. 해지는 되돌리기 어렵습니다.',
  who:'계약자 본인.',
  docs:['계약자 본인인증 수단','환급금 받을 본인 계좌(공식 화면 입력)'],
  steps:['공식 채널에서 예상 환급금·불이익 확인','본인인증','해지 신청·동의','환급금 입금 확인'],
  caution:'해지하면 보장이 끝나고 같은 조건으로 다시 가입하지 못할 수 있습니다. 결정 전에 설계사나 고객센터 설명을 꼭 들으세요.'
},{
  title:'Cancellation and Refunds',desc:'Cancel a policy and receive the surrender value. Cancellation is hard to reverse.',
  who:'The policyholder.',
  docs:['Policyholder’s identity verification method','Your own bank account for the refund (entered on the official page)'],
  steps:['Check the expected refund and disadvantages on an official channel','Verify your identity','Apply and consent to cancellation','Confirm the refund deposit'],
  caution:'Cancelling ends your coverage, and you may not be able to rejoin on the same terms. Get an explanation from your agent or customer service first.'
}),
S('policy-loan','payment','required','homepage',null,{
  title:'보험계약대출',desc:'해지환급금 범위 안에서 대출을 받을 수 있는 상품이 있습니다. 가능 여부는 계약마다 다릅니다.',
  who:'계약자 본인.',
  docs:['계약자 본인인증 수단','본인 계좌(공식 화면 입력)'],
  steps:['공식 채널에서 대출 가능 여부·금리 확인','본인인증','신청·동의','입금 확인'],
  caution:'이자가 발생하며, 상환하지 않으면 보장이나 환급금에 영향을 줄 수 있습니다.'
},{
  title:'Policy Loans',desc:'Some policies allow a loan within the surrender value. Availability differs by policy.',
  who:'The policyholder.',
  docs:['Policyholder’s identity verification method','Your own bank account (entered on the official page)'],
  steps:['Check eligibility and interest on an official channel','Verify your identity','Apply and consent','Confirm the deposit'],
  caution:'Interest applies, and an unpaid loan can affect coverage or the surrender value.'
}),
S('accident','emergency','no','phone',null,{
  title:'자동차 사고접수',desc:'자동차 사고가 나면 안전을 확보한 뒤 보험사에 사고를 접수합니다.',
  who:'운전자·계약자 등 사고 당사자 누구나 전화로 접수할 수 있습니다.',
  docs:['차량번호','사고 장소·시간','상대 차량 정보(가능한 경우)','현장 사진(안전할 때)'],
  steps:['부상자 확인 및 119·112 신고(필요 시)','2차 사고 예방(비상등·안전지대 이동)','보험사 고객센터 1588-3344로 사고 접수','접수 번호 받기','안내에 따라 처리'],
  caution:'사람이 다쳤으면 먼저 119에 신고하세요. 현장에서 합의나 과실 인정을 서두르지 마세요.'
},{
  title:'Report a Car Accident',desc:'After a car accident, make the scene safe and then report the accident to the insurer.',
  who:'Anyone involved (driver, policyholder) can report by phone.',
  docs:['Vehicle registration number','Place and time of the accident','Other vehicle’s details (if possible)','Photos of the scene (when safe)'],
  steps:['Check for injuries and call 119 (ambulance/fire) or 112 (police) if needed','Prevent a second accident (hazard lights, move to a safe place)','Call LOTTE customer service 1588-3344 to report','Get the report number','Follow the instructions'],
  caution:'If anyone is hurt, call 119 first. Do not rush to settle or admit fault at the scene.'
}),
S('roadside','emergency','no','phone',null,{
  title:'긴급출동 서비스',desc:'배터리 방전·타이어 펑크·견인 등 차량 고장 시 긴급출동을 요청합니다. 이용 가능 여부는 가입 특약에 따라 다릅니다.',
  who:'긴급출동 특약에 가입한 계약의 운전자.',
  docs:['차량번호','현재 위치','고장 내용'],
  steps:['안전한 곳으로 이동·비상등','고객센터 1588-3344에 긴급출동 요청','차량번호·위치 안내','도착 안내 확인'],
  caution:'특약별 이용 횟수·거리 제한이 있을 수 있습니다. 고속도로에서는 차량 밖 안전지대로 대피하세요.'
},{
  title:'Roadside Assistance',desc:'Request roadside help for a dead battery, flat tire, towing, etc. Availability depends on your roadside endorsement.',
  who:'Drivers covered by a policy with the roadside assistance endorsement.',
  docs:['Vehicle registration number','Your current location','What is wrong with the vehicle'],
  steps:['Move to a safe place and turn on hazard lights','Call customer service 1588-3344 for roadside assistance','Give your plate number and location','Wait for the arrival notice'],
  caution:'There may be limits on the number of uses or towing distance. On expressways, wait outside the vehicle in a safe area.'
})
]);
const NOTICE=Object.freeze({
  ko:['저는 롯데손해보험 보험설계사이지만, 계약자 본인의 인증, 동의 또는 전자서명이 필요한 보험 업무는 고객을 대신하여 처리할 수 없습니다.','이러한 업무는 롯데손해보험 공식 홈페이지, 모바일 홈페이지 또는 고객센터를 통해 해당 계약에 필요한 절차에 따라 직접 신청해 주시기 바랍니다.','다만 언어소통의 어려움, 외국인등록정보 문제, 본인인증 오류 또는 특별한 상황이 있는 경우에는 담당 설계사인 저에게 직접 전화해 주십시오.','필요한 경우 롯데손해보험 본사와 협의하여 가능한 해결 방법과 필요한 절차를 안내해 드리겠습니다. 본사 협의가 계약 변경 승인이나 대리처리를 보장하는 것은 아닙니다.'],
  enTitle:'Important Notice for LOTTE Insurance Customers',
  en:['Although I am a LOTTE Insurance agent, certain insurance services require the policyholder’s personal identity verification, consent, or electronic signature.','I cannot complete these required procedures on your behalf.','Please use the official LOTTE Insurance website, mobile website, or customer service center to complete the applicable procedures yourself.','However, if you experience language difficulties, identity verification problems, foreign resident registration issues, or other special circumstances, please call me directly.','When necessary, I can consult LOTTE Insurance headquarters to help you find an appropriate solution and clarify the required procedures.','Consultation with headquarters does not guarantee approval or authorize me to act in your place.']
});
const FAQ=Object.freeze([
  {ko:['설계사가 운전자 추가를 대신 해 줄 수 있나요?','계약자 본인인증·동의·전자서명이 필요한 절차는 설계사가 대신할 수 없습니다. 공식 홈페이지·모바일·고객센터에서 직접 신청해 주세요. 진행이 어려우면 담당 설계사에게 전화하세요.'],en:['Can my agent add a driver for me?','No. Steps that require the policyholder’s identity verification, consent or e-signature cannot be done by the agent. Apply on the official website, mobile site or through customer service. If you get stuck, call your agent.']},
  {ko:['외국인등록번호로 본인인증이 안 돼요.','공식 고객센터(1588-3344)에 먼저 문의하시고, 해결되지 않으면 담당 설계사에게 전화하세요. 필요한 경우 설계사가 본사와 가능한 방법을 협의합니다. 인증번호·외국인등록번호를 에코디나 설계사에게 보내지 마세요.'],en:['Identity verification with my foreign resident registration number fails.','Contact the official customer center (1588-3344) first. If it is not resolved, call your agent, who can consult headquarters about available options. Never send verification codes or your registration number to EKODI or your agent.']},
  {ko:['변경은 언제부터 효력이 있나요?','공식 처리 완료 후 보험사가 안내한 시각부터입니다. 완료 안내를 받기 전에는 변경된 조건으로 운전하지 마세요.'],en:['When does a change take effect?','From the time the insurer states after official processing is complete. Do not drive under the new conditions before you receive confirmation.']},
  {ko:['에코디보험은 롯데손해보험 공식 사이트인가요?','아닙니다. 에코디보험은 독립적인 고객지원·설계사 상담 서비스입니다. 실제 신청과 처리는 롯데손해보험 공식 채널에서 이루어집니다.'],en:['Is EKODI Insurance LOTTE Insurance’s official site?','No. EKODI Insurance is an independent customer support and agent consultation service. Applications and processing happen on LOTTE Insurance’s official channels.']},
  {ko:['AI가 보험금 지급 여부를 알려 줄 수 있나요?','아니요. AI와 설계사는 보장·지급·승인을 확정하지 않습니다. 결과는 약관과 보험사 심사로 결정됩니다.'],en:['Can the AI tell me whether my claim will be paid?','No. Neither the AI nor your agent can confirm coverage, payment or approval. That is decided by your policy terms and the insurer’s review.']},
  {ko:['사고가 났어요. 무엇부터 하나요?','부상자가 있으면 119에 먼저 신고하고, 안전을 확보한 뒤 고객센터 1588-3344로 사고를 접수하세요.'],en:['I had an accident. What do I do first?','If anyone is hurt, call 119 first. Once safe, report the accident to customer service at 1588-3344.']}
]);
return Object.freeze({OFFICIAL,AGENT,CATEGORIES,SERVICES,NOTICE,FAQ});
})();
