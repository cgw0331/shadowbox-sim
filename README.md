# ShadowBox Sim

**[바로 플레이 · Play](https://cgw0331.github.io/shadowbox-sim/)**　·　**[여우 조립 시작 · Build the Fox](https://cgw0331.github.io/shadowbox-sim/?card=foxlab)**　·　[제작자 GitHub · @cgw0331](https://github.com/cgw0331)　·　[AI 제작 가이드](SKILL.md)

한 장의 그림을 오리고, 굽히고, 겹쳐서 입체 카드로 만드는 브라우저 공방입니다. 여우, 토끼, 고래 도안이 들어 있어요. 내 그림을 가져와 선반에서 다듬고, 뒤에서 엠보싱한 다음 검은 양면테이프로 층을 만들어 보세요.

<p align="center"><a href="https://cgw0331.github.io/shadowbox-sim/?card=foxshow"><img src="examples/StarryFox.png" width="342" alt="Assembled Starry Fox with raised ears, cheeks, tail and a star pin"></a></p>

## 별밤의 여우 조립하기

**[연습용 선반](https://cgw0331.github.io/shadowbox-sim/?card=foxlab)** · **[완성 예시](https://cgw0331.github.io/shadowbox-sim/?card=foxshow)** · **[편집 가능한 StarryFox.SB](examples/StarryFox.SB)**

25개 조각을 7단계에 걸쳐 올려 보세요. **한 장 올리기**는 선반의 조각을 한 장씩 꺼냅니다. **단계 전체**는 같은 단계의 남은 조각들을 한 번에 놓습니다. **튜토리얼 → 얼굴 구부리기**에서 여우의 이마나 볼에 찍힌 점을 끌어 모양을 바꿔 보세요. 카드 전체에는 직접 조절할 수 있는 점이 75개 있습니다.

**Starry Fox** has 25 pieces and 75 editable bend points. Follow seven stages using **Place One** or assemble an entire stage. Select **Tutorial → Bend the Face** to reshape the forehead and cheeks. You can save the practice card and the completed example independently.

## 첫 작품

1. 상단 **튜토리얼**에서 **첫 작품 튜토리얼** 또는 **별밤의 여우 조립하기**를 고르세요. 여우 조립 연습과 완성 예시는 따로 저장됩니다.
2. **한 장 올리기**로 선반에서 조각을 옮기고, **T**로 받침에 붙이세요. 우클릭 드래그로 회전하고 휠로 확대하거나 휠을 누른 채 화면을 옮기세요.
3. **완성하기 → 작업 파일 저장**으로 수정 가능한 `.SB`을 백업하세요. 같은 메뉴에서 PNG와 Blender용 GLB도 만들 수 있습니다.
4. 다른 브라우저에서 이어 하려면 상단의 **도안 이름 → 작업 파일 열기**를 선택하세요. 브라우저별 임시 저장과 보관함은 다른 사이트, 기기 또는 오프라인 파일로 자동 이전되지 않습니다.

**Quick start.** Open the workshop, choose **ENG → Tutorial → Assemble the Starry Fox** and follow seven steps. Try right-drag to orbit, scroll to zoom and middle-drag to pan. **Finish → Save Project** keeps your layers editable. **Designs → Open Project** loads an existing project. Work stays in your browser unless you export or share it.

## 실행과 배포

- 브라우저만으로 실행됩니다. 서버 코드, 데이터베이스 서버, API 키, 외부 폰트나 CDN은 필요 없습니다.
- 개발 중에는 저장소 루트에서 `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs`를 실행하고 [로컬 공방](http://127.0.0.1:8000/)을 여세요.
- 오프라인용은 `python3 tools/build_offline.py --output ShadowBoxSim.html`로 만듭니다. 생성한 HTML을 파일 탐색기나 Finder에서 더블클릭하세요. 그림과 윤곽선 계산용 워커까지 한 파일에 들어 있습니다.
- 저장소를 공개하기 전 배포할 그림과 코드의 사용 범위를 확인하세요. 개인 작업물과 별도 캐릭터 도안은 이 배포본에서 제외했습니다.

### GitHub Pages

게임은 `main` 브랜치의 `/docs`에서 정적 페이지로 배포됩니다. 저장소를 포크한 경우 **Settings → Pages → Deploy from a branch → main → /docs**를 선택하세요. [GitHub Pages 설정 문서](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## LLM으로 조립하기

[SKILL.md](SKILL.md)에는 파일을 읽고 Python을 실행할 수 있는 에이전트가 사용할 작업 순서가 들어 있습니다. [레시피 규격](tools/README.md)과 [예제](examples/fox.json)를 함께 알려 주세요. 실행 환경에 모델이나 API 키를 설정할 필요는 없습니다.

> SKILL.md와 examples/fox.json을 읽고 여우의 스카프는 0.4 mm, 꼬리는 0.8 mm 간격으로 만들어 줘. 별 장식은 투명 레진으로 마감하고 원본과 다른 이름의 JSON과 .SB 파일을 만들어 줘.

```sh
python3 tools/make_project.py examples/fox.json --check
python3 tools/make_project.py examples/fox.json -o my-fox.SB
python3 tools/test_make_project.py
```

Python 3.9 이상에서 별도 패키지 없이 실행할 수 있습니다. 새 이미지를 쓰려면 PNG와 조각의 외곽 좌표가 필요합니다. 레시피에서 테이프 종류와 높이를 지정할 수 있습니다. 여러 조각이 실제로 함께 움직이게 하려면 공방에서 **붙이기**를 사용하세요. 프로젝트에 포함된 사용자 이미지는 파일을 공유할 때 함께 전달됩니다.

**Try the sample without Python.** Download [fox.SB](examples/fox.SB) and open it in the workshop to edit the nine pieces. A code-capable agent can create another project using [SKILL.md](SKILL.md), the [recipe reference](tools/README.md) and Python 3.9+. No hosted AI service is connected to the editor.
