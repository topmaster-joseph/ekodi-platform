import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PLATFORM_EXECUTION_SURFACES } from '../platform-route-registry.js';
import { MARKETING_CANONICAL_PROJECTIONS } from '../marketing-canonical-projection.js';
import {
  legacyBackedHosts,
  proxiedOriginHosts,
  networkBackedHosts,
  retirementTargetHost,
  unsafeRetirementTargets,
  formatUnsafeRetirementTargets,
} from '../scripts/retirement-origin-safety.mjs';

// EKODI-RETIREMENT-ORIGIN-SAFETY-001
// 고정된 호스트 이름을 단언하지 않는다. 규칙 자체를 일부러 틀린 입력으로 검사하고,
// 실제 설정에 대해서는 저장소에서 읽어낸 값으로만 검사한다. 조작 입력의 호스트는
// 예약 시험 도메인(example.test)을 쓴다.

test('legacyHost 를 가진 실행 표면만 네트워크 의존으로 수집된다', () => {
  const surfaces = [
    { id: 'proxied', prefix: '/proxied', legacyHost: 'proxied.example.test' },
    { id: 'bound', prefix: '/bound', binding: 'BOUND', virtualHost: 'bound.example.test' },
  ];
  assert.deepEqual(legacyBackedHosts(surfaces), ['proxied.example.test']);
});

test('binding 으로만 연결된 표면은 virtualHost 가 있어도 수집되지 않는다', () => {
  // 이 한 줄이 3차 은퇴를 허용하는 근거다. 조건이 무너지면 AI 관문도 차단된다.
  const surfaces = [{ id: 'bound', prefix: '/bound', binding: 'BOUND', virtualHost: 'bound.example.test' }];
  assert.deepEqual(legacyBackedHosts(surfaces), []);
});

test('마케팅 프록시는 sourceOrigin 만 네트워크 의존으로 수집한다', () => {
  const projections = [{
    prefix: '/tenant/marketing',
    sourceOrigin: 'https://tenant.example.test',
    entryPath: '/',
    hiddenOrigins: ['https://scrubbed.example.test'],
  }];
  assert.deepEqual(proxiedOriginHosts(projections), ['tenant.example.test']);
});

test('hiddenOrigins 만 있는 호스트는 네트워크 의존이 아니다', () => {
  const projections = [{ prefix: '/x', sourceOrigin: '', hiddenOrigins: ['https://scrubbed.example.test'] }];
  assert.deepEqual(proxiedOriginHosts(projections), []);
});

test('networkBackedHosts 는 두 출처를 합치고 중복을 제거해 정렬한다', () => {
  const hosts = networkBackedHosts({
    executionSurfaces: [
      { legacyHost: 'shared.example.test' },
      { legacyHost: 'beta.example.test' },
    ],
    projections: [
      { sourceOrigin: 'https://shared.example.test' },
      { sourceOrigin: 'https://alpha.example.test' },
    ],
  });
  assert.deepEqual(hosts, ['alpha.example.test', 'beta.example.test', 'shared.example.test']);
});

test('은퇴 대상 호스트 이름은 라벨과 루트 도메인으로 만들어진다', () => {
  assert.equal(retirementTargetHost('alpha', 'example.test'), 'alpha.example.test');
  assert.equal(retirementTargetHost('ALPHA', 'EXAMPLE.TEST'), 'alpha.example.test');
  assert.equal(retirementTargetHost('', 'example.test'), '');
  assert.equal(retirementTargetHost('alpha', ''), '');
});

test('정규 경로가 아직 불러오는 호스트를 대상으로 삼으면 걸러낸다', () => {
  const config = {
    rootDomain: 'example.test',
    targets: [
      { label: 'alpha', service: 'ekodi-alpha' },
      { label: 'safe', service: 'ekodi-safe' },
    ],
  };
  const findings = unsafeRetirementTargets(config, ['alpha.example.test']);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].label, 'alpha');
  assert.equal(findings[0].host, 'alpha.example.test');
});

test('네트워크 의존이 없는 설정은 통과한다', () => {
  const config = { rootDomain: 'example.test', targets: [{ label: 'safe', service: 'ekodi-safe' }] };
  assert.deepEqual(unsafeRetirementTargets(config, ['alpha.example.test']), []);
});

test('대소문자가 달라도 같은 호스트로 본다', () => {
  const config = { rootDomain: 'Example.Test', targets: [{ label: 'Alpha', service: 'ekodi-alpha' }] };
  assert.equal(unsafeRetirementTargets(config, ['ALPHA.EXAMPLE.TEST']).length, 1);
});

test('거부 메시지는 라벨과 호스트를 모두 이름으로 밝힌다', () => {
  const message = formatUnsafeRetirementTargets([{ label: 'alpha', host: 'alpha.example.test' }]);
  assert.match(message, /alpha\.example\.test/);
  assert.match(message, /- alpha:/);
  assert.match(message, /원본을 플랫폼으로 옮긴 뒤에 은퇴/);
  assert.equal(formatUnsafeRetirementTargets([]), '');
});

test('마케팅 정규 프록시의 원본은 모두 보호 대상으로 집계된다', () => {
  const backed = new Set(networkBackedHosts({
    executionSurfaces: PLATFORM_EXECUTION_SURFACES,
    projections: MARKETING_CANONICAL_PROJECTIONS,
  }));
  assert.ok(MARKETING_CANONICAL_PROJECTIONS.length >= 5, '마케팅 정규 경로가 등록되어 있다');
  for (const projection of MARKETING_CANONICAL_PROJECTIONS) {
    const host = new URL(projection.sourceOrigin).hostname.toLowerCase();
    assert.ok(backed.has(host), `${projection.prefix} 의 원본은 은퇴 금지 대상이어야 한다`);
  }
});

test('AI 관문 정규 경로는 서비스 바인딩이라 네트워크 의존이 아니다', () => {
  const surface = PLATFORM_EXECUTION_SURFACES.find(item => item.id === 'ai');
  assert.ok(surface, 'AI 실행 표면이 등록되어 있다');
  assert.ok(surface.binding, 'AI 경로는 서비스 바인딩으로 연결된다');
  assert.equal(surface.legacyHost, undefined, 'AI 경로는 호스트를 네트워크로 불러오지 않는다');
});

test('3차 은퇴 설정은 네트워크 의존 호스트를 대상으로 삼지 않는다', () => {
  const config = JSON.parse(fs.readFileSync('config/retire-public-subdomains-wave3.json', 'utf8'));
  assert.equal(config.rootDomain, 'ekodi.kr');
  assert.ok(config.targets.length >= 1);
  const findings = unsafeRetirementTargets(config, networkBackedHosts({
    executionSurfaces: PLATFORM_EXECUTION_SURFACES,
    projections: MARKETING_CANONICAL_PROJECTIONS,
  }));
  assert.deepEqual(findings, [], formatUnsafeRetirementTargets(findings));
});

// 순수 함수만 검사하면 스크립트가 그 함수를 실제로 부르는지는 증명되지 않는다.
// 호출이 끊겨도 위 시험은 모두 통과하므로, 스크립트를 직접 돌려서 확인한다.
test('은퇴 스크립트는 위험한 대상을 실제로 거부한다', () => {
  const surface = PLATFORM_EXECUTION_SURFACES.find(item => item.legacyHost);
  assert.ok(surface, '네트워크로 불러오는 실행 표면이 하나 이상 있다');
  const label = String(surface.legacyHost).split('.')[0];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ekodi-retirement-guard-'));
  const file = path.join(dir, 'unsafe.json');
  fs.writeFileSync(file, JSON.stringify({
    version: 1,
    rootDomain: 'ekodi.kr',
    status: 'staged',
    note: '가드 검증용 조작 설정',
    targets: [{ label, service: `ekodi-${label}`, apexHealth: `https://ekodi.kr/${label}` }],
  }));
  try {
    const run = spawnSync(process.execPath, ['scripts/retire-worker-custom-domains.mjs', '--config', file, '--dry-run'], {
      encoding: 'utf8',
      timeout: 20000,
    });
    const output = `${run.stdout || ''}${run.stderr || ''}`;
    assert.notEqual(run.status, 0, '위험한 대상은 계획 단계에서 거부되어야 한다');
    assert.match(output, /정규 경로의 원본/, '거부 사유가 설명되어야 한다');
    assert.match(output, new RegExp(`- ${label}:`), '어느 대상이 문제인지 이름을 밝혀야 한다');
    assert.doesNotMatch(output, /^PLAN /m, '거부된 설정에 대한 계획이 출력되어서는 안 된다');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// 3차 실행 워크플로의 안전 속성. 각 줄을 따로 고정해서 한 줄을 지워도 다른 단언이
// 덮어주지 않게 한다.
test('3차 은퇴 워크플로는 분리를 수동 실행으로만 허용한다', () => {
  const lane = fs.readFileSync('.github/workflows/retire-public-subdomains-wave3.yml', 'utf8');
  const retireAt = lane.indexOf('\n  retire:');
  assert.ok(retireAt > 0, 'retire 작업이 있다');
  const retire = lane.slice(retireAt);
  assert.match(retire, /if: github\.event_name == 'workflow_dispatch'/, '병합만으로는 분리되지 않는다');
  assert.doesNotMatch(retire, /if: github\.event_name != 'pull_request'/, 'push 로 분리되는 모양이어서는 안 된다');
  assert.match(retire, /needs: validate/, '계획 검증을 통과해야 한다');
  assert.match(retire, /environment: production/, '운영 환경 승인을 거친다');
});

test('3차 은퇴 워크플로는 계획 단계에서 dry-run 과 가드 시험을 모두 돌린다', () => {
  const lane = fs.readFileSync('.github/workflows/retire-public-subdomains-wave3.yml', 'utf8');
  const validate = lane.slice(lane.indexOf('\n  validate:'), lane.indexOf('\n  retire:'));
  assert.match(validate, /--config config\/retire-public-subdomains-wave3\.json --dry-run/, '계획을 먼저 검증한다');
  assert.match(validate, /node --test test\/retirement-origin-safety\.test\.mjs/, '안전 가드를 레인에서 증명한다');
  assert.match(validate, /node --check scripts\/retirement-origin-safety\.mjs/, '가드 파일의 문법을 검사한다');
});

test('이미 올라간 은퇴 설정들도 같은 규칙을 지킨다', () => {
  const backed = networkBackedHosts({
    executionSurfaces: PLATFORM_EXECUTION_SURFACES,
    projections: MARKETING_CANONICAL_PROJECTIONS,
  });
  for (const wave of ['wave1', 'wave2', 'wave3']) {
    const path = `config/retire-public-subdomains-${wave}.json`;
    if (!fs.existsSync(path)) continue;
    const config = JSON.parse(fs.readFileSync(path, 'utf8'));
    const findings = unsafeRetirementTargets(config, backed);
    assert.deepEqual(findings, [], `${wave}: ${formatUnsafeRetirementTargets(findings)}`);
  }
});
