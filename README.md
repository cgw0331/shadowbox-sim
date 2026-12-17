# ShadowBox Sim

**[한국어](README.md)** · [English](README.en.md)

**[웹에서 바로 만들기](https://cgw0331.github.io/shadowbox-sim/)** · **[오프라인판 다운로드 · ZIP](https://cgw0331.github.io/shadowbox-sim/ShadowBoxSim.zip)** · [별밤의 여우 조립하기](https://cgw0331.github.io/shadowbox-sim/?card=foxlab) · [제작자 @cgw0331](https://github.com/cgw0331)

그림을 오리고, 종이를 구부리고, 한 겹씩 쌓아 입체 카드를 만드는 무료 웹 공방입니다. 여우, 토끼, 고래 도안으로 시작하거나 **내 그림**을 눌러 직접 그린 그림을 불러오세요. 화면 오른쪽 위의 **KO / ENG**로 언어를 바꿀 수 있어요.

<p align="center"><a href="https://cgw0331.github.io/shadowbox-sim/?card=foxshow"><img src="examples/StarryFox.png" width="320" alt="별밤의 여우 완성 예시. 둥글게 올린 볼과 꼬리, 스카프의 별 브로치가 보입니다."></a></p>

## 별밤의 여우 조립하기

[연습용 선반](https://cgw0331.github.io/shadowbox-sim/?card=foxlab) · [완성 예시 돌려 보기](https://cgw0331.github.io/shadowbox-sim/?card=foxshow) · [편집용 StarryFox.SB](examples/StarryFox.SB)

1. **튜토리얼 → 별밤의 여우 조립하기**에서 조각 25개를 7단계에 걸쳐 올려 보세요. 직접 오리는 법부터 익히려면 **첫 작품 튜토리얼**을 선택하세요.
2. **한 장 올리기**로 조각을 하나씩 꺼내고 `T`를 눌러 아래 종이에 붙이세요. **단계 전체**는 현재 단계에서 남은 조각을 한 번에 놓습니다.
3. **튜토리얼 → 얼굴 구부리기**에서 이마나 볼의 점을 위아래로 끌어 높이를 조절하세요. 얼굴에는 점이 5개, 카드 전체에는 75개 있어요. 조립 연습과 완성 예시는 따로 저장됩니다.

## 겹친 종이의 흰 옆면 감추기

**색칠 → 옆면 칠하기 → 옆에서 보기**로 카드를 기울이세요. 여러 조각이 보이면 **선택 조각**과 **보이는 전체** 중 채울 범위를 먼저 고르세요.

| 색상 | 효과 |
| --- | --- |
| **검은색** | 종이와 받침 옆면을 검게 채워 층 사이에 짙은 그림자가 생긴 것처럼 보여요. |
| **주변 색** | 잘린 선을 따라 앞면의 색을 가져옵니다. 여우 꼬리의 주황색 털과 흰 털이 옆면까지 이어져요. |
| **내 색** | 팔레트에서 고른 한 가지 색으로 옆면 전체를 채웁니다. |

부분별로 칠하려면 팔레트에서 색을 골라 선택한 조각의 가장자리를 따라 그리세요. 전체 채우기는 붓으로 칠한 곳까지 덮으므로 두 방법을 함께 쓸 때는 전체를 먼저 채우세요. **색 초기화**로 원래 종이색을 복원할 수 있어요. 바로 전 변경만 취소하려면 `Ctrl/⌘ + Z`를 누르세요.

## 조작법

| 동작 | 조작 |
| --- | --- |
| 카드 회전 / 평면으로 복귀 | 마우스 오른쪽 버튼을 누른 채 드래그 / `0` |
| 확대·축소 / 확대 후 화면 이동 | 휠 돌리기 / 휠을 누른 채 드래그 |
| 앞뒷면 전환 / 구부리기 | `F` / `B` |
| 조각 복제 / 검은 양면테이프로 붙이기 | `Ctrl/⌘ + D` / `T` |
| 실행 취소 / 다시 실행 | `Ctrl/⌘ + Z` / `Ctrl/⌘ + Shift + Z` |

## 저장과 내보내기

작업은 **현재 브라우저의 사이트 저장소**에 도안별로 자동 저장됩니다. `IndexedDB`와 `localStorage`를 사용합니다. 같은 기기에서 같은 브라우저 프로필과 주소로 돌아오면 이어서 작업할 수 있어요. 브라우저 데이터를 지우거나 시크릿 창을 닫으면 작업이 사라질 수 있습니다.

**완성하기**에서 미리보기를 드래그해 원하는 각도를 잡으세요. 휠을 돌려 확대하고 휠을 누른 채로 구도를 조절할 수 있어요.

| 메뉴 | 결과 |
| --- | --- |
| **PNG 저장** | 미리보기 각도와 선택한 액자를 담은 이미지 |
| **GIF 저장** | 미리보기 각도에서 출발해 오른쪽으로 한 바퀴씩 계속 회전하는 GIF |
| **3D 모델 저장** | 보이는 종이와 칠한 옆면, 검은 테이프가 한 작품으로 조립된 GLB. Blender에서 glTF 2.0으로 불러올 수 있습니다. |
| **작업 파일 저장** | 작업대와 선반의 조각을 다시 편집할 수 있는 `.SB` 파일 |

웹판과 오프라인판, 다른 브라우저나 기기 사이에는 자동 동기화가 없습니다. 옮기기 전에 **작업 파일 저장**으로 백업하고, 새 공방에서 상단의 **도안 이름 → 작업 파일 열기**를 선택하세요. 직접 불러온 그림도 작업 파일에 포함되므로 공유 전에 확인하세요.

## 오프라인 실행과 GPU 가속

[오프라인판 ZIP](https://cgw0331.github.io/shadowbox-sim/ShadowBoxSim.zip)을 내려받아 압축을 모두 풀고 **ShadowBoxSim.html**을 더블클릭하세요. 그림과 윤곽선을 계산하는 코드가 한 파일에 들어 있어 인터넷 연결이나 별도 설치가 필요 없습니다.

카드를 옆으로 많이 기울일 때 느리다면 오른쪽 위 **GPU** 버튼으로 가속을 켜 보세요. 이 옵션은 로컬 파일과 이 컴퓨터에서 실행한 로컬 서버에서만 사용할 수 있습니다. 공개 웹판에서는 버튼을 누르면 안내가 뜹니다. WebGL 2 지원 여부와 체감 속도는 그래픽 장치와 브라우저 설정에 따라 달라집니다.

## AI 에이전트로 카드 만들기

Python을 실행할 수 있는 에이전트에 [SKILL.md](SKILL.md), [레시피 규격](tools/README.md), [여우 예제](examples/fox.json)를 알려 주세요. 공방에 모델이나 API 키를 설정할 필요가 없습니다. 예제의 조각 9개를 직접 열어 보려면 [fox.SB](examples/fox.SB)를 사용하세요.

> SKILL.md와 examples/fox.json을 읽고 스카프 간격은 0.4 mm, 꼬리는 0.8 mm로 맞춰 줘. 별 브로치는 투명 레진으로 마감하고 원본과 다른 이름으로 JSON과 .SB 파일을 만들어 줘.

저장소 루트에서 Python 3.9 이상으로 실행하세요. 추가 패키지는 필요 없습니다.

```sh
python3 tools/make_project.py examples/fox.json --check
python3 tools/make_project.py examples/fox.json -o my-fox.SB
python3 tools/test_make_project.py
```

새 그림으로 레시피를 만들 때는 PNG와 조각별 외곽 좌표가 필요합니다. 레시피의 테이프 종류와 간격은 층의 모양을 정합니다. 여러 조각을 한꺼번에 옮기려면 공방에서 **붙이기**로 연결하세요.

## 개발과 배포

저장소 루트에서 아래 명령을 실행한 뒤 [로컬 공방](http://127.0.0.1:8000/)을 여세요.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

오프라인용 단일 HTML은 다음 명령으로 만들 수 있습니다.

```sh
python3 tools/build_offline.py --output ShadowBoxSim.html
```

공개판은 `main` 브랜치의 `/docs`에서 배포하는 정적 사이트입니다. 포크에서 배포하려면 [GitHub Pages 설정](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)에서 **Settings → Pages → Deploy from a branch → main → /docs**를 선택하세요. 그림과 코드를 공개하기 전에 배포 권한과 공개할 파일을 확인하세요.
