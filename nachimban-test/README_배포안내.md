# 2028 내 입시 나침반 — 1단계 배포·설정 안내 (v0.1.0)

이 패키지는 **`2028 내 입시 나침반` 1단계 기본 뼈대**입니다. 실제 비밀번호, 해시, 솔트, 토큰, 학생 데이터, 외부 CDN, 분석·광고 스크립트는 **0건**입니다.

## 1. GitHub 저장소 & GitHub Pages 배포

두 개의 저장소를 만들어 검수용과 배포용을 분리합니다.

1. **검수용 저장소**: `nachimban-2028-test`
   - 이 폴더(`nachimban-2028`) 안의 모든 파일을 그대로 올립니다.
   - `Settings > Pages > Build and deployment > Source: Deploy from a branch`
   - Branch를 `main` / `/ (root)`로 저장하면 테스트 주소가 발급됩니다.
2. **배포용 저장소**: `nachimban-2028`
   - 검수가 끝난 버전만 배포합니다.
   - 동일하게 `Settings > Pages`에서 `main` / `/ (root)`로 활성화합니다.

> 참고: `sw.js`는 상대 경로(`./`)를 사용하므로 GitHub Pages 하위 경로(`https://<아이디>.github.io/nachimban-2028-test/`)에서도 그대로 동작합니다.

## 2. Google Apps Script 비밀번호 확인 서버 설정

1. [Google Apps Script](https://script.google.com)에서 새 프로젝트를 만듭니다.
2. `gas/Code.gs` 내용을 그대로 붙여 넣고 저장합니다.
3. **비밀번호 설정 (평문을 코드에 절대 적지 않음)**:
   - 왼쪽 **프로젝트 설정 > 스크립트 속성 > 스크립트 속성 추가**
   - 속성 이름 `PW_PLAIN`, 값에 정한 비밀번호(8자 이상, 영문+숫자 권장)를 임시 입력 후 저장
   - 에디터 상단에서 `setPassword` 함수를 선택해 **1회 실행**
   - 실행이 끝나면 스크립트 속성에 `PW_SALT`, `PW_HASH`, `PW_VERSION`이 자동 생성되고 `PW_PLAIN`은 즉시 삭제됩니다.
4. **웹앱 배포**:
   - 오른쪽 위 **배포 > 새 배포 > 유형: 웹 앱**
   - 다음 사용자 인증 정보로 실행: **나**
   - 액세스 권한이 있는 사용자: **모든 사용자**
   - 발급된 웹 앱 URL(`/exec`)을 복사합니다.
5. **앱에 연결**:
   - `app/config.js`의 `AUTH_ENDPOINT` 값에 복사한 웹 앱 URL만 넣습니다.
   - 배포 후 학교 와이파이 환경에서 접속이 되는지 확인하고, 차단될 경우 학생 안내에 따라 **LTE나 집 와이파이로 1회 접속**합니다.

## 3. 보안·개인정보 점검 체크리스트

- 코드·GitHub·조율 시트에 비밀번호·해시·솔트·토큰·학생 데이터가 없는가?
- `sw.js`에서 `script.google.com` 요청이 `network-only`로 캐시에서 제외되어 있는가?
- 학생 기록(`dpa.student.*`)과 공용 데이터 캐시(`dpa-data-v1`)가 분리되어 있는가?
- 백업 JSON(`nachimban-backup-YYYY-MM-DD.json`) 파일명에 학생 이름이 들어가지 않는가?
