# 모두키즈

빌드 도구 없이 HTML 파일로 실행하는 세 가지 어린이 놀이입니다.

- `index.html`: 놀이 선택 화면
- `xmas-tree/xmas-tree.html`: 반짝반짝 트리
- `yogijogi/yogijogi.html`: 요기조기
- `language-playground/language-playground.html`: 글자 놀이터

## 로컬에서 확인

이 폴더에서 `python3 -m http.server 8000 --bind 127.0.0.1`을 실행하고 `http://127.0.0.1:8000/`으로 접속합니다. 종료는 Ctrl+C입니다. 파일을 직접 열어도 게임 선택은 가능하지만 설치와 오프라인 저장은 HTTPS 또는 localhost에서 확인해야 합니다.

## GitHub Pages에 게시

1. 이 폴더의 파일과 하위 폴더를 GitHub 저장소에 올립니다. `.claude` 폴더와 `.DS_Store`는 올리지 않습니다.
2. 저장소의 **Settings → Pages → Build and deployment**에서 **Deploy from a branch**를 선택합니다.
3. **main**, **/(root)**를 선택하고 저장합니다.
4. 게시가 완료되면 Pages에 표시되는 주소를 공유합니다. 프로젝트 저장소의 주소는 보통 `https://사용자명.github.io/저장소명/`입니다.

경로는 모두 상대경로를 사용하므로 저장소 이름이 달라도 동작합니다. 무료 계정의 Pages는 공개 저장소에서 사용할 수 있습니다.

## 수정사항 반영

수정한 파일을 main 브랜치에 커밋·푸시하면 같은 웹주소에 다시 게시됩니다. GitHub 게시에는 최대 10분 정도 걸릴 수 있습니다. 인터넷에 연결해 게임을 다시 열거나 새로고침하면 게시된 내용을 받습니다. 진행 중인 놀이는 자동 새로고침하지 않습니다.

`sw.js`는 네트워크를 먼저 확인하고 오프라인일 때만 저장된 파일을 사용합니다. 파일을 추가·이름 변경하면 `CORE` 목록을 함께 수정하고 `VERSION`을 올립니다. 앱 전체를 하나의 고정 버전으로 묶는 배포 구조는 아니므로, 여러 파일을 함께 바꿀 때는 호환성을 유지해 주세요.

## 홈 화면에 추가

GitHub Pages의 HTTPS 주소를 기기에서 열고 첫 화면의 ‘홈 화면에 추가’ 안내를 따릅니다. 홈 아이콘을 누르면 주소창 없는 독립 창으로 실행됩니다. 웹 브라우저 엔진으로 실행하는 PWA이며 앱스토어 설치형 앱과는 실행 방식이 다릅니다. 기기마다 설치 메뉴가 다르므로 실제 대상 기기에서 확인해 주세요.

첫 화면에 ‘오프라인 놀이 준비 완료’가 표시되면 세 게임과 필요한 로컬 파일이 저장된 것입니다. 인터넷 없이 기본 놀이를 열 수 있습니다. 웹 글꼴은 시스템 글꼴로 대체될 수 있고, 음성 합성은 설치된 음성과 OS/브라우저에 따라 인터넷 연결이 필요할 수 있습니다. 기기의 사이트 데이터 삭제나 저장 공간 정리로 오프라인 파일이 사라질 수 있습니다.

게임 기록은 각 기기·브라우저의 로컬 저장소에 보관됩니다. 기존 file:// 실행에서 저장한 기록이나 다른 브라우저·기기의 기록을 자동으로 가져오거나 동기화하지 않습니다.

공식 안내: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

PWA 안내: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing
