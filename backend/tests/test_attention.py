import base64
import unittest
import cv2
import numpy as np
import torch

try:
    from backend.inference import GradCAM3D, attention_sequence
except ModuleNotFoundError:
    from inference import GradCAM3D, attention_sequence


class TestAttention(unittest.TestCase):
    def test_temporal_alignment(self):
        grid = np.zeros((4, 7, 7), dtype=np.float32)
        grid[-1] = 1
        images, scores = attention_sequence(grid)
        self.assertEqual(len(images), 32)
        self.assertEqual(len(scores), 32)
        self.assertTrue(np.all(np.diff(scores) >= 0))
        for index, alpha in [(0, 0), (31, 255)]:
            raw = base64.b64decode(images[index].split(",")[1])
            overlay = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_UNCHANGED)
            self.assertEqual(overlay.shape, (112, 112, 4))
            self.assertTrue(np.all(overlay[:, :, 3] == alpha))

    def test_zero_activation_is_transparent(self):
        _, scores = attention_sequence(np.zeros((4, 7, 7)))
        self.assertEqual(scores, [0] * 32)



class TestSinglePassInference(unittest.TestCase):
    def test_matches_full_backward_and_removes_hook(self):
        with torch.random.fork_rng(devices=[]):
            torch.manual_seed(42)
            conv = torch.nn.Conv3d(3, 4, 3, padding=1)
            norm = torch.nn.BatchNorm3d(4)
            net = torch.nn.Sequential(
                conv, norm, torch.nn.ReLU(), torch.nn.AdaptiveAvgPool3d(1),
                torch.nn.Flatten(), torch.nn.Linear(4, 1)
            ).eval()
            x = torch.randn(1, 3, 4, 8, 8)
            features = conv(x)
            features.retain_grad()
            expected = net[1:](features)
            expected.backward()
            weights = features.grad.mean((2, 3, 4), keepdim=True)
            reference = (weights * features.detach()).sum(1).relu().squeeze()
            net.zero_grad(set_to_none=True)
            net.requires_grad_(False)
            norm.requires_grad_(True)
            cam = GradCAM3D(net, conv, norm)
            calls = []
            handle = net.register_forward_hook(lambda *args: calls.append(1))
            try:
                score, heat = cam.predict_with_cam(x)
            finally:
                handle.remove()
            self.assertEqual(len(calls), 1)
            self.assertEqual(score, expected.item())
            np.testing.assert_array_equal(heat, reference.numpy())
            self.assertFalse(conv._forward_hooks)
            self.assertTrue(all(p.grad is None for p in net.parameters()))
