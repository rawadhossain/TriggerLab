import numpy as np

from l1trig.control.replay import replay_ad_loop


def test_replay_on_hand_computed_stream():
    # 2 skipped events, then chunks of 4, 4 and a partial chunk of 2
    bkg = np.array([99, 99, 1, 5, 7, 2, 10, 31, 40, 5, 60, 1], dtype=np.float32)
    sig = np.array([0, 0, 6, 1, 1, 1, 31, 31, 1, 1, 1, 1], dtype=np.float32)

    pd = replay_ad_loop(bkg, 5.0, start=2, chunk=4, kp=1.0, target=25.0, signals={"s": sig})
    # chunk 1: cut 5, pass 5 and 7 (>=) -> 50 %, cut 5 + (50-25) = 30
    # chunk 2: cut 30, pass 31, 40 -> 50 %, cut 55; chunk 3: cut 55, pass 60 -> 50 %
    np.testing.assert_array_equal(pd["cuts"], [5, 30, 55])
    np.testing.assert_array_equal(pd["rates"], [50, 50, 50])
    np.testing.assert_array_equal(pd["eff"]["s"], [25, 50, 0])
    np.testing.assert_array_equal(pd["cum"]["s"], [25, 37.5, 25])

    const = replay_ad_loop(bkg, 5.0, start=2, chunk=4, kp=0, target=25.0, signals={"s": sig})
    np.testing.assert_array_equal(const["cuts"], [5, 5, 5])
    np.testing.assert_array_equal(const["rates"], [50, 100, 50])
    np.testing.assert_array_equal(const["cum"]["s"], [25, 37.5, 25])
