cmake_minimum_required(VERSION 3.20)
project(liner_audio_core CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_library(liner_audio_core src/audio_core.cpp)
target_include_directories(liner_audio_core PUBLIC include)

enable_testing()
add_executable(core_smoke_test tests/smoke.cpp)
target_link_libraries(core_smoke_test PRIVATE liner_audio_core)
add_test(NAME core_smoke_test COMMAND core_smoke_test)
