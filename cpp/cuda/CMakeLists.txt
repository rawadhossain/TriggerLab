cmake_minimum_required(VERSION 3.24)
project(l1trig_cuda LANGUAGES CXX)

option(WITH_CUDA "build the GPU executable" ON)
find_package(Python3 REQUIRED COMPONENTS Interpreter)

set(REPO_DIR ${CMAKE_CURRENT_SOURCE_DIR}/../..)
set(EMULATION_CONFIG ${REPO_DIR}/configs/integer_emulation.yaml CACHE FILEPATH "Integer emulation config (variants, sources)")
set(GEN_DIR ${CMAKE_BINARY_DIR}/generated)

# types and weight literals are generated from the firmware and result JSONs, not typed by hand
execute_process(
  COMMAND ${Python3_EXECUTABLE} ${REPO_DIR}/src/l1trig/cuda/gen_header.py ${EMULATION_CONFIG} ${GEN_DIR}/variants.h
  WORKING_DIRECTORY ${REPO_DIR} RESULT_VARIABLE gen_rc)
if(NOT gen_rc EQUAL 0)
  message(FATAL_ERROR "gen_header.py failed")
endif()

set(CMAKE_CXX_STANDARD 17)
add_executable(score_cpu score_cpu.cpp)
target_include_directories(score_cpu PRIVATE ${CMAKE_CURRENT_SOURCE_DIR} ${GEN_DIR})
target_compile_options(score_cpu PRIVATE -O2 -ffp-contract=off)

if(WITH_CUDA)
  enable_language(CUDA)
  set(CMAKE_CUDA_STANDARD 17)
  set(CMAKE_CUDA_ARCHITECTURES 120)  # RTX 5070 Laptop GPU, compute capability 12.0
  add_executable(score_gpu score_gpu.cu)
  target_include_directories(score_gpu PRIVATE ${CMAKE_CURRENT_SOURCE_DIR} ${GEN_DIR})
  target_compile_options(score_gpu PRIVATE $<$<COMPILE_LANGUAGE:CUDA>:--fmad=false>)
endif()
