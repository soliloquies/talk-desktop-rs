#!/usr/bin/env bash
# Build a separate, offline FFmpeg executable, not a linked application dependency.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
target="${1:?target triple required}"
work="${2:-$(mktemp -d)}"
mkdir -p "$work"; work="$(cd "$work" && pwd)"
ffver=7.1.6
ohver=2.6.0
ffsha=d1406dea139dba8b99409d78222272fe25fe30cc5dad7e11c70874f45e4ed17f
ohsha=558544ad358283a7ab2930d69a9ceddf913f4a51ee9bf1bfb9e377322af81a69
ff="$work/ffmpeg-$ffver.tar.xz"; oh="$work/openh264-$ohver.tar.gz"
[[ -f "$ff" ]] || curl --fail --location --retry 3 -o "$ff" "https://ffmpeg.org/releases/ffmpeg-$ffver.tar.xz"
[[ -f "$oh" ]] || curl --fail --location --retry 3 -o "$oh" "https://github.com/cisco/openh264/archive/refs/tags/v$ohver.tar.gz"
check() {
  local actual
  if command -v sha256sum >/dev/null; then actual=$(sha256sum "$2"); else actual=$(shasum -a 256 "$2"); fi
  [[ "${actual%% *}" == "$1" ]] || { echo "Source digest mismatch: $2"; exit 1; }
}
check "$ffsha" "$ff"; check "$ohsha" "$oh"
tar -xJf "$ff" -C "$work"; tar -xzf "$oh" -C "$work"
prefix="$work/prefix"
jobs="${TALK_RS_CODEC_JOBS:-4}"
extra=(); options=(); ext=""
case "$target" in
  x86_64-pc-windows-msvc)
    # The CLI sidecar is cross-runtime standalone, not linked to the MSVC Rust app.
    build_os=mingw_nt; arch=x86_64; staticlibs='-lstdc++ -static-libstdc++ -static-libgcc -lm'
    options+=(--target-os=mingw32 --arch=x86_64 --extra-ldflags="-static -static-libgcc -static-libstdc++")
    ext=.exe;;
  aarch64-apple-darwin)
    build_os=darwin; arch=arm64; staticlibs='-lc++ -lm'
    export MACOSX_DEPLOYMENT_TARGET=14.0
    options+=(--target-os=darwin --arch=aarch64);;
  x86_64-unknown-linux-gnu)
    build_os=linux; arch=x86_64; staticlibs='-lstdc++ -lm -lpthread';;
  *) echo "Unsupported codec target $target"; exit 1;;
esac
# Local source-build test can run without nasm; published Windows uses nasm.
if ! command -v nasm >/dev/null && [[ "$arch" == x86_64 ]]; then extra+=(USE_ASM=No); options+=(--disable-x86asm); fi
make -C "$work/openh264-$ohver" -j"$jobs" OS="$build_os" ARCH="$arch" PREFIX="$prefix" STATIC_LDFLAGS="$staticlibs" ${extra[@]+"${extra[@]}"} install-static
export PKG_CONFIG_PATH="$prefix/lib/pkgconfig"
cd "$work/ffmpeg-$ffver"
./configure --disable-gpl --disable-nonfree --disable-autodetect --disable-network --disable-doc --disable-debug \
  --disable-shared --enable-static --disable-programs --enable-ffmpeg --disable-everything \
  --enable-libopenh264 --pkg-config-flags=--static \
  --enable-protocol=file,pipe --enable-demuxer=mov,matroska,avi --enable-muxer=mp4 \
  --enable-decoder=h264,hevc,vp8,vp9,av1,mpeg4,mjpeg,prores,rawvideo,aac,aac_latm,mp3,opus,vorbis,ac3,eac3,pcm_s16le,pcm_s24le,pcm_s32le,pcm_f32le,alac \
  --enable-parser=h264,hevc,vp8,vp9,av1,mpeg4video,aac,aac_latm,mpegaudio,opus,vorbis,ac3 \
  --enable-encoder=libopenh264,aac --enable-bsf=aac_adtstoasc,h264_mp4toannexb,hevc_mp4toannexb,extract_extradata \
  --enable-filter=scale,format,aformat,aresample,transpose,hflip,vflip,rotate,null,anull,fps,setsar,setdar,buffer,abuffer,buffersink,abuffersink,trim,atrim,setpts,asetpts \
  "${options[@]}"
make -j"$jobs" ffmpeg$ext
bin="$root/src-tauri/binaries"
notices="$root/src-tauri/resources/codec"
mkdir -p "$bin" "$notices"
install -m 755 "ffmpeg$ext" "$bin/talk-ffmpeg-$target$ext"
# Corresponding FFmpeg source, license, build instructions and exact dependency pin.
cp "$ff" "$notices/"
cp COPYING.LGPLv2.1 "$notices/FFmpeg-COPYING.LGPLv2.1"
if [[ -f COPYING.LGPLv3 ]]; then cp COPYING.LGPLv3 "$notices/FFmpeg-COPYING.LGPLv3"; fi
cp "$work/openh264-$ohver/LICENSE" "$notices/OpenH264-LICENSE"
cp "$root/scripts/build-video-codec.sh" "$notices/"
cp "$root/docs/VIDEO-CODEC-NOTICES.md" "$notices/"
"$bin/talk-ffmpeg-$target$ext" -version
"$bin/talk-ffmpeg-$target$ext" -hide_banner -encoders | grep libopenh264
