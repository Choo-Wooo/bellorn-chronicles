# 벨로른 연대기 공식 홈페이지

[공식 홈페이지](https://choo-wooo.github.io/bellorn-chronicles/) · [다운로드와 접속 방법](https://choo-wooo.github.io/bellorn-chronicles/download.html)

공개되는 파일은 `site/`에 있습니다. HTML, 도감 데이터, 직업 영상·음원과 시네마틱을 모두 포함합니다. `main`에 push하면 GitHub Actions가 경로·크기·시네마틱 해시를 검사한 뒤 GitHub Pages에 배포합니다. 진행 상태는 저장소의 **Actions → Deploy Bellorn Chronicles to Pages**에서 확인할 수 있습니다.

## 웹 수정과 배포

이 저장소에서 직접 수정할 때는 `site/`의 변경 사항을 커밋하고 `git push origin main`을 실행하세요. 로컬 미리보기는 `python3 -m http.server 8000 --directory site` 실행 후 `http://localhost:8000/`을 열면 됩니다.

서버 프로젝트의 공식 배포본을 가져올 때는 아래 명령을 사용하세요. 동기화는 `site/` 전체를 다시 생성합니다. 계속 유지할 수정은 동기화 원본이나 변환 스크립트에도 반영하세요.

```bash
# 원본 동기화와 검증
bash scripts/sync-and-publish.sh

# 동기화, 검증, 커밋과 푸시
bash scripts/sync-and-publish.sh --push -m "접속 안내 갱신"

# 독립 체크아웃에서 공개 파일만 검증
python3 scripts/site_bundle.py --validate-only
```

동기화에는 Python 3.11 이상과 H.264·VP9·AAC·Opus 인코더를 포함한 FFmpeg가 필요합니다. 기본 입력은 이 저장소와 나란히 있는 `MineCraft_Server/dist/{official-site,class-skill-previews-v7}`입니다. 다른 위치에서는 `BELLORN_DIST`를 해당 `dist` 디렉터리로 지정하세요. 스크립트는 원본을 읽어 독립 파일을 만들고, 직업 자료를 `site/media/class-skills/`에 놓습니다. 시네마틱은 720p·30fps로 변환하며 두 매니페스트에 공개본의 크기와 해시를 기록합니다. 원본 SHA-256과 인코딩 옵션을 키로 사용해 `${XDG_CACHE_HOME:-~/.cache}/bellorn-chronicles/encodes`에서 결과를 재사용합니다.

3분 공식 티저의 1080p MP4·WebM, 포스터와 썸네일은 `site/media/teaser-3min/`에 원본 그대로 배치합니다. 동기화와 Actions 모두 네 파일의 바이트 수와 SHA-256을 승인 목록과 대조합니다.

이 Mac의 작업 사본에는 배포 파일 전체가 있습니다. Git 이력 안의 큰 파일 사본은 필요할 때 GitHub에서 받도록 구성해 작업 공간을 절약합니다. 일반적인 전체 복제로도 같은 사이트를 배포할 수 있습니다.

## 조직 루트 주소로 이전

1. GitHub에 `bellorn-chronicles` 조직을 만들고 저장소를 생성할 권한을 확인하세요.
2. 현재 저장소의 **Settings → General → Transfer**에서 새 소유자를 조직으로 선택하고, 저장소 이름을 `bellorn-chronicles.github.io`로 지정하세요. 이전 후 로컬에서 `git remote set-url origin https://github.com/bellorn-chronicles/bellorn-chronicles.github.io.git`을 실행하세요.
3. 이전한 저장소의 **Settings → Pages → Source**를 **GitHub Actions**로 설정하고 **Actions → Run workflow**를 실행하세요. 성공 후 `https://bellorn-chronicles.github.io/`에서 접속과 미디어 재생을 확인하고 이 README의 공개 링크와 이용자 안내를 갱신하세요. 페이지 내부 링크는 상대경로를 사용합니다.

[GitHub의 사용자·조직 사이트 주소 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [저장소 이전 안내](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)
