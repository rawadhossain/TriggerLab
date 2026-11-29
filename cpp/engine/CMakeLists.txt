cmake_minimum_required(VERSION 3.20)
project(l1trig_engine CXX)

find_package(ROOT REQUIRED COMPONENTS ROOTDataFrame ROOTNTuple)

set(REPO_DIR ${CMAKE_CURRENT_SOURCE_DIR}/../..)
set(FIRMWARE_DIR ${REPO_DIR}/build/hls/design_points/realdata_DP_main/firmware
    CACHE PATH "hls4ml-generated firmware of the DP_main design point")
set(TYPES_JSON ${REPO_DIR}/results/precision_study/design_points_types.json
    CACHE FILEPATH "resolved design-point types (Phase 1B)")

# score-stage types come from the design-point results, not typed by hand
file(READ ${TYPES_JSON} types_json)
foreach(t input_t xhat_t diff_t sq_t sse_t)
  string(JSON value GET ${types_json} realdata_DP_main score_stage ${t})
  string(TOUPPER ${t} T)
  list(APPEND score_defs "SCORE_${T}=${value}")
  message(STATUS "score ${t}: ${value}")
endforeach()

add_executable(engine engine.cpp ${FIRMWARE_DIR}/ae_realdata.cpp)
target_include_directories(engine PRIVATE ${CMAKE_CURRENT_SOURCE_DIR} ${FIRMWARE_DIR} ${FIRMWARE_DIR}/ap_types)
target_compile_definitions(engine PRIVATE ${score_defs} "WEIGHTS_DIR=\"${FIRMWARE_DIR}/weights\"")
# no fused multiply-add, so the double arithmetic matches numpy
target_compile_options(engine PRIVATE -ffp-contract=off)
target_link_libraries(engine PRIVATE ROOT::ROOTDataFrame ROOT::ROOTNTuple)
