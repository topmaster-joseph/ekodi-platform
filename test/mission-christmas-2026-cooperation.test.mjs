import test from 'node:test';
import assert from 'node:assert/strict';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
const row={activity_key:'261225-christmas-cooperation',title:'기관·단체 협력',starts_at:'2099-12-25T15:00:00+09:00',registration_open:true};
test('cooperation uses independent contact form, never an event seat',()=>{
 const html=renderMissionChristmas2026({activities:[row]});
 assert.match(html,/data-christmas-partner/);
 assert.match(html,/name="organization"/);assert.match(html,/name="details"/);
 assert.doesNotMatch(html,/name="activity" value="261225-christmas-cooperation"|name="phone"|name="email"/);
 assert.match(html,/협력 문의는 행사 참석 신청과 별개/);
});
test('closed cooperation does not render inquiry form',()=>{
 assert.doesNotMatch(renderMissionChristmas2026({activities:[{...row,registration_open:false}]}),/data-christmas-partner/);
});
